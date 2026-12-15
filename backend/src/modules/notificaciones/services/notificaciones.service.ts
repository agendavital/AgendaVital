import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { getResendConfig } from '../../../common/resend-config';
import { sendAppointmentReminder } from './appointment-reminder-email';

@Injectable()
export class NotificacionesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificacionesService.name);
  private reminderTimer?: NodeJS.Timeout;
  private isProcessingReminders = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.ENABLE_APPOINTMENT_EMAIL_REMINDERS !== 'true') return;
    if (!this.getReminderConfig()) {
      this.logger.warn(
        'Recordatorios sin configurar: revisa RESEND_API_KEY, RESEND_FROM y FRONTEND_URL.',
      );
      return;
    }

    this.reminderTimer = setInterval(() => {
      void this.processAppointmentReminders();
    }, 60_000);
    this.reminderTimer.unref();
    void this.processAppointmentReminders();
  }

  onModuleDestroy() {
    if (this.reminderTimer) clearInterval(this.reminderTimer);
  }

  async findAll(userId: number) {
    const now = new Date();
    const notifications = await this.prisma.notificacion.findMany({
      where: {
        UsuarioDestinatarioId: userId,
        Canal: { in: ['INTERNO', 'EMAIL'] },
        OR: [
          {
            Canal: 'INTERNO',
            TipoEvento: { not: 'RECORDATORIO_CITA' },
          },
          {
            TipoEvento: 'RECORDATORIO_CITA',
            Estado: { not: 'CANCELADA' },
            ProgramadaEn: { lte: now },
            Cita: {
              is: {
                EstadoCita: { is: { Codigo: 'PROGRAMADA' } },
                Disponibilidad: { is: { InicioEn: { gt: now } } },
              },
            },
          },
        ],
      },
      orderBy: [{ ProgramadaEn: 'desc' }, { NotificacionId: 'desc' }],
      take: 100,
      select: {
        NotificacionId: true,
        TipoEvento: true,
        Asunto: true,
        Mensaje: true,
        ProgramadaEn: true,
        LeidaEn: true,
      },
    });

    return notifications.map((notification) => this.toListItem(notification));
  }

  async markAsRead(notificationId: string, userId: number) {
    if (!/^\d+$/.test(notificationId)) {
      throw new BadRequestException(
        'El identificador de notificación no es válido.',
      );
    }

    await this.prisma.notificacion.updateMany({
      where: {
        NotificacionId: BigInt(notificationId),
        UsuarioDestinatarioId: userId,
        Canal: { in: ['INTERNO', 'EMAIL'] },
        LeidaEn: null,
      },
      data: { LeidaEn: new Date() },
    });

    const notification = await this.prisma.notificacion.findFirst({
      where: {
        NotificacionId: BigInt(notificationId),
        UsuarioDestinatarioId: userId,
      },
      select: {
        NotificacionId: true,
        TipoEvento: true,
        Asunto: true,
        Mensaje: true,
        ProgramadaEn: true,
        LeidaEn: true,
      },
    });

    if (!notification) {
      throw new NotFoundException('No se encontró esa notificación.');
    }

    return this.toListItem(notification);
  }

  private toListItem(notification: {
    NotificacionId: bigint;
    TipoEvento: string;
    Asunto: string | null;
    Mensaje: string;
    ProgramadaEn: Date;
    LeidaEn: Date | null;
  }) {
    return {
      id: notification.NotificacionId.toString(),
      event: notification.TipoEvento,
      title: notification.Asunto ?? 'Notificación de AgendaVital',
      message: notification.Mensaje,
      date: notification.ProgramadaEn.toISOString(),
      readAt: notification.LeidaEn?.toISOString() ?? null,
      read: notification.LeidaEn !== null,
    };
  }

  private async processAppointmentReminders() {
    if (this.isProcessingReminders) return;
    const config = this.getReminderConfig();
    if (!config) return;
    this.isProcessingReminders = true;
    try {
      const now = new Date();
      const staleProcessingBefore = new Date(now.getTime() - 10 * 60_000);
      const reminders = await this.prisma.notificacion.findMany({
        where: {
          Canal: 'EMAIL',
          TipoEvento: 'RECORDATORIO_CITA',
          OR: [
            { Estado: 'PENDIENTE', ProgramadaEn: { lte: now } },
            {
              Estado: 'PROCESANDO',
              ProgramadaEn: { lt: staleProcessingBefore },
            },
          ],
        },
        orderBy: [{ ProgramadaEn: 'asc' }, { NotificacionId: 'asc' }],
        take: 25,
        select: {
          NotificacionId: true,
          Estado: true,
          ProgramadaEn: true,
          Usuario: { select: { Correo: true } },
          Cita: {
            select: {
              EstadoCita: { select: { Codigo: true } },
              Disponibilidad: { select: { InicioEn: true } },
            },
          },
          IntentoNotificacion: {
            select: { NumeroIntento: true },
            orderBy: { NumeroIntento: 'desc' },
            take: 1,
          },
        },
      });

      for (const reminder of reminders) {
        if (
          !reminder.Cita ||
          reminder.Cita.EstadoCita.Codigo !== 'PROGRAMADA' ||
          reminder.Cita.Disponibilidad.InicioEn <= now
        ) {
          await this.prisma.notificacion.updateMany({
            where: {
              NotificacionId: reminder.NotificacionId,
              Estado: reminder.Estado,
            },
            data: { Estado: 'CANCELADA' },
          });
          continue;
        }

        const claim = await this.prisma.notificacion.updateMany({
          where: {
            NotificacionId: reminder.NotificacionId,
            Estado: reminder.Estado,
            Cita: {
              is: {
                EstadoCita: { is: { Codigo: 'PROGRAMADA' } },
                Disponibilidad: { is: { InicioEn: { gt: new Date() } } },
              },
            },
            ProgramadaEn:
              reminder.Estado === 'PENDIENTE'
                ? { lte: now }
                : { lt: staleProcessingBefore },
          },
          data: { Estado: 'PROCESANDO', ProgramadaEn: now },
        });
        if (claim.count !== 1) continue;

        const attemptNumber =
          (reminder.IntentoNotificacion[0]?.NumeroIntento ?? 0) + 1;
        if (attemptNumber > 3) {
          await this.prisma.notificacion.update({
            where: { NotificacionId: reminder.NotificacionId },
            data: { Estado: 'FALLIDA' },
          });
          continue;
        }

        try {
          const messageId = await sendAppointmentReminder(config, {
            notificationId: reminder.NotificacionId,
            to: reminder.Usuario.Correo,
          });

          await this.prisma.$transaction([
            this.prisma.intentoNotificacion.create({
              data: {
                NotificacionId: reminder.NotificacionId,
                NumeroIntento: attemptNumber,
                Estado: 'ENVIADO',
                ReferenciaProveedor: messageId.slice(0, 150),
              },
            }),
            this.prisma.notificacion.update({
              where: { NotificacionId: reminder.NotificacionId },
              data: { Estado: 'ENVIADA' },
            }),
          ]);
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message.slice(0, 1000)
              : 'Error al enviar el recordatorio';
          const retryAt = new Date(Date.now() + 5 * 60_000);
          await this.prisma.$transaction([
            this.prisma.intentoNotificacion.create({
              data: {
                NotificacionId: reminder.NotificacionId,
                NumeroIntento: attemptNumber,
                Estado: 'FALLIDO',
                DetalleError: message,
              },
            }),
            this.prisma.notificacion.update({
              where: { NotificacionId: reminder.NotificacionId },
              data: {
                Estado: attemptNumber >= 3 ? 'FALLIDA' : 'PENDIENTE',
                ProgramadaEn: retryAt,
              },
            }),
          ]);
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error de notificaciones';
      console.error('[Recordatorios de AgendaVital]', message.slice(0, 500));
    } finally {
      this.isProcessingReminders = false;
    }
  }

  private getReminderConfig() {
    const resend = getResendConfig();
    const frontendUrl = process.env.FRONTEND_URL?.split(',')[0]?.trim();
    if (!resend.configured || !frontendUrl) return null;

    try {
      const url = new URL(frontendUrl);
      if (!['http:', 'https:'].includes(url.protocol)) return null;
      return {
        apiKey: resend.apiKey,
        from: resend.from,
        portalUrl: url.origin,
      };
    } catch {
      return null;
    }
  }
}

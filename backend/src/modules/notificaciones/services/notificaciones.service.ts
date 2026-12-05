import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { getSmtpConfig } from '../../../common/smtp-config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class NotificacionesService implements OnModuleInit, OnModuleDestroy {
  private reminderTimer?: NodeJS.Timeout;
  private isProcessingReminders = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.ENABLE_APPOINTMENT_EMAIL_REMINDERS !== 'true') return;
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
    if (this.isProcessingReminders || !this.hasEmailConfiguration()) return;
    this.isProcessingReminders = true;
    try {
      const now = new Date();
      const staleProcessingBefore = new Date(now.getTime() - 10 * 60_000);
      const reminders = await this.prisma.notificacion.findMany({
        where: {
          Canal: 'EMAIL',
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
          UsuarioDestinatarioId: true,
          Asunto: true,
          Mensaje: true,
          Estado: true,
          ProgramadaEn: true,
          Usuario: { select: { Correo: true, Nombres: true } },
          Cita: {
            select: {
              EstadoCita: { select: { Codigo: true } },
              Disponibilidad: {
                select: {
                  InicioEn: true,
                  Clinica: { select: { Nombre: true, Ciudad: true } },
                },
              },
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
          const smtp = getSmtpConfig();
          const transporter = nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure,
            auth: { user: smtp.user, pass: smtp.pass },
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 15_000,
          });
          const appointmentDate = new Intl.DateTimeFormat('es-CO', {
            dateStyle: 'full',
            timeStyle: 'short',
            timeZone: 'America/Bogota',
          }).format(reminder.Cita.Disponibilidad.InicioEn);
          const clinic = reminder.Cita.Disponibilidad.Clinica;
          const clinicLabel = clinic.Ciudad
            ? `${clinic.Nombre}, ${clinic.Ciudad}`
            : clinic.Nombre;
          const frontendUrl = process.env.FRONTEND_URL!.split(',')[0].trim();
          const logoUrl = new URL(
            '/icono_AgendaVital.svg',
            frontendUrl,
          ).toString();
          const sendResult = await transporter.sendMail({
            from: smtp.from,
            to: reminder.Usuario.Correo,
            subject: reminder.Asunto ?? 'Recordatorio de cita ocupacional',
            text: `Hola ${reminder.Usuario.Nombres}, te recordamos tu cita ocupacional del ${appointmentDate} en ${clinicLabel}. Si necesitas ayuda, ingresa a AgendaVital.`,
            html: this.buildReminderEmail({
              name: reminder.Usuario.Nombres,
              appointmentDate,
              clinicLabel,
              logoUrl,
              frontendUrl,
            }),
          });

          await this.prisma.$transaction([
            this.prisma.intentoNotificacion.create({
              data: {
                NotificacionId: reminder.NotificacionId,
                NumeroIntento: attemptNumber,
                Estado: 'ENVIADO',
                ReferenciaProveedor: sendResult.messageId?.slice(0, 150),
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
              : 'Error SMTP';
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

  private hasEmailConfiguration() {
    return getSmtpConfig().configured && Boolean(process.env.FRONTEND_URL);
  }

  private buildReminderEmail(input: {
    name: string;
    appointmentDate: string;
    clinicLabel: string;
    logoUrl: string;
    frontendUrl: string;
  }) {
    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        };
        return entities[character];
      });
    const name = escapeHtml(input.name);
    const appointmentDate = escapeHtml(input.appointmentDate);
    const clinicLabel = escapeHtml(input.clinicLabel);
    const logoUrl = escapeHtml(input.logoUrl);
    const frontendUrl = escapeHtml(input.frontendUrl);

    return `<!doctype html><html lang="es"><body style="margin:0;background:#f3f6f8;font-family:Arial,sans-serif;color:#17324d"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:24px 32px;background:#102f49;color:#fff"><img src="${logoUrl}" alt="AgendaVital" width="44" height="44" style="vertical-align:middle;margin-right:12px"><strong style="font-size:22px;vertical-align:middle">AgendaVital</strong></td></tr><tr><td style="padding:32px"><p>Hola ${name},</p><h1 style="font-size:24px">Recordatorio de tu cita ocupacional</h1><p>Te recordamos que tienes una cita programada:</p><p><strong>Fecha y hora:</strong> ${appointmentDate}<br><strong>Clínica:</strong> ${clinicLabel}</p><p>Si necesitas consultar tu proceso, ingresa a tu cuenta.</p><p style="margin:28px 0"><a href="${frontendUrl}" style="display:inline-block;background:#087653;color:#fff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:8px">Abrir AgendaVital</a></p><p style="font-size:13px;color:#607386">Este mensaje es un recordatorio automático. No respondas a este correo.</p></td></tr></table></td></tr></table></body></html>`;
  }
}

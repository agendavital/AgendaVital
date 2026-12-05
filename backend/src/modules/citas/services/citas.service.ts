import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { AvailabilityQueryDto } from '../dto/availability-query.dto';
import { AppointmentListItemDto } from '../dto/appointment-list-item.dto';
import { CreateAppointmentDto } from '../dto/create-appointment.dto';
import { CancelAppointmentDto } from '../dto/cancel-appointment.dto';

@Injectable()
export class CitasService {
  constructor(private readonly prisma: PrismaService) {}

  async getFormOptions(userId: number, role: string) {
    if (role !== 'ADMIN' && role !== 'HR') {
      throw new ForbiddenException(
        'Solo administración o recursos humanos pueden programar citas.',
      );
    }
    const now = new Date();
    const user = await this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: { EmpresaId: true },
    });
    if (!user) {
      return { examRequests: [], clinics: [], initialStatusConfigured: false };
    }
    const requestScope =
      role === 'HR'
        ? { ProcesoOcupacional: { is: { EmpresaId: user.EmpresaId ?? -1 } } }
        : {};
    const [requests, clinics, initialStatus] = await Promise.all([
      this.prisma.solicitudExamen.findMany({
        where: {
          ...requestScope,
          EstadoSolicitud: { Codigo: 'SOLICITADA' },
          Cita: { is: null },
        },
        orderBy: { SolicitadaEn: 'asc' },
        select: {
          SolicitudExamenId: true,
          TipoExamen: { select: { Nombre: true } },
          ProcesoOcupacional: {
            select: {
              Candidato: {
                select: {
                  TipoDocumento: true,
                  NumeroDocumento: true,
                  Usuario: { select: { Nombres: true, Apellidos: true } },
                },
              },
              Empresa: { select: { RazonSocial: true } },
            },
          },
        },
      }),
      this.prisma.clinica.findMany({
        where: {
          Activa: true,
          Disponibilidad: {
            some: {
              Estado: 'DISPONIBLE',
              InicioEn: { gt: now },
              Cita: { is: null },
            },
          },
        },
        orderBy: [{ Ciudad: 'asc' }, { Nombre: 'asc' }],
        select: {
          ClinicaId: true,
          Nombre: true,
          Ciudad: true,
          Direccion: true,
        },
      }),
      this.prisma.estadoCita.findUnique({
        where: { Codigo: 'PROGRAMADA' },
        select: { EstadoCitaId: true },
      }),
    ]);

    return {
      examRequests: requests.map((request) => ({
        id: request.SolicitudExamenId.toString(),
        candidateName:
          `${request.ProcesoOcupacional.Candidato.Usuario.Nombres} ${request.ProcesoOcupacional.Candidato.Usuario.Apellidos}`.trim(),
        document: `${request.ProcesoOcupacional.Candidato.TipoDocumento} ${request.ProcesoOcupacional.Candidato.NumeroDocumento}`,
        company: request.ProcesoOcupacional.Empresa.RazonSocial,
        examType: request.TipoExamen.Nombre,
      })),
      clinics: clinics.map((clinic) => ({
        id: clinic.ClinicaId,
        name: clinic.Nombre,
        city: clinic.Ciudad,
        address: clinic.Direccion,
      })),
      initialStatusConfigured: Boolean(initialStatus),
    };
  }

  async getAvailability(query: AvailabilityQueryDto, role: string) {
    if (role !== 'ADMIN' && role !== 'HR') {
      throw new ForbiddenException(
        'Solo administración o recursos humanos pueden consultar horarios para programar.',
      );
    }
    const from = new Date(query.from);
    const to = new Date(query.to);
    const now = new Date();

    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) {
      throw new BadRequestException('El rango de fechas no es válido.');
    }
    if (to <= from || to.getTime() - from.getTime() > 25 * 60 * 60 * 1000) {
      throw new BadRequestException(
        'Consulta un solo día para buscar horarios disponibles.',
      );
    }

    const slots = await this.prisma.disponibilidad.findMany({
      where: {
        ClinicaId: query.clinicId,
        Clinica: { is: { Activa: true } },
        Estado: 'DISPONIBLE',
        InicioEn: { gte: from, lt: to, gt: now },
        Cita: { is: null },
      },
      orderBy: { InicioEn: 'asc' },
      select: {
        DisponibilidadId: true,
        InicioEn: true,
        FinEn: true,
        Profesional: {
          select: { Usuario: { select: { Nombres: true, Apellidos: true } } },
        },
      },
    });

    return slots.map((slot) => ({
      id: slot.DisponibilidadId.toString(),
      startsAt: slot.InicioEn.toISOString(),
      endsAt: slot.FinEn.toISOString(),
      professionalName: slot.Profesional
        ? `${slot.Profesional.Usuario.Nombres} ${slot.Profesional.Usuario.Apellidos}`.trim()
        : null,
    }));
  }

  async findAll(
    userId: number,
    role: string,
  ): Promise<AppointmentListItemDto[]> {
    const user = await this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: { EmpresaId: true, ClinicaId: true },
    });
    if (!user) return [];
    const where =
      role === 'ADMIN'
        ? {}
        : role === 'HR' && user.EmpresaId
          ? {
              SolicitudExamen: {
                is: {
                  ProcesoOcupacional: { is: { EmpresaId: user.EmpresaId } },
                },
              },
            }
          : (role === 'CLINIC' || role === 'DOCTOR') && user.ClinicaId
            ? { Disponibilidad: { is: { ClinicaId: user.ClinicaId } } }
            : { CitaId: -1n };
    const appointments = await this.prisma.cita.findMany({
      where,
      orderBy: { Disponibilidad: { InicioEn: 'asc' } },
      select: this.appointmentSelect,
    });

    return appointments.map((appointment) => this.toListItem(appointment));
  }

  async create(
    input: CreateAppointmentDto,
    createdByUserId: number,
    role: string,
  ) {
    if (role !== 'ADMIN' && role !== 'HR') {
      throw new ForbiddenException(
        'Solo administración o recursos humanos pueden programar citas.',
      );
    }
    const user = await this.prisma.usuario.findUnique({
      where: { UsuarioId: createdByUserId },
      select: { EmpresaId: true, ClinicaId: true },
    });
    if (!user) throw new NotFoundException('No se encontró el usuario.');
    const examRequestId = BigInt(input.examRequestId);
    const availabilityId = BigInt(input.availabilityId);
    const now = new Date();

    const initialStatus = await this.prisma.estadoCita.findUnique({
      where: { Codigo: 'PROGRAMADA' },
      select: { EstadoCitaId: true },
    });
    if (!initialStatus) {
      throw new InternalServerErrorException(
        'No está configurado el estado inicial PROGRAMADA.',
      );
    }

    let appointmentId: bigint;
    try {
      appointmentId = await this.prisma.$transaction(async (transaction) => {
        const [request, slot] = await Promise.all([
          transaction.solicitudExamen.findUnique({
            where: { SolicitudExamenId: examRequestId },
            select: {
              SolicitudExamenId: true,
              EstadoSolicitud: { select: { Codigo: true } },
              Cita: { select: { CitaId: true } },
              TipoExamen: { select: { Nombre: true } },
              ProcesoOcupacional: {
                select: {
                  EmpresaId: true,
                  ProcesoOcupacionalId: true,
                  Candidato: {
                    select: {
                      UsuarioId: true,
                      Usuario: {
                        select: { Nombres: true, Apellidos: true },
                      },
                    },
                  },
                },
              },
            },
          }),
          transaction.disponibilidad.findUnique({
            where: { DisponibilidadId: availabilityId },
            select: {
              DisponibilidadId: true,
              ClinicaId: true,
              InicioEn: true,
              Estado: true,
              Clinica: {
                select: { Activa: true, Nombre: true, Ciudad: true },
              },
              Cita: { select: { CitaId: true } },
            },
          }),
        ]);

        if (!request) {
          throw new NotFoundException('No se encontró la solicitud de examen.');
        }
        if (request.EstadoSolicitud.Codigo !== 'SOLICITADA') {
          throw new BadRequestException(
            'La solicitud ya no está pendiente de programación.',
          );
        }
        if (
          role === 'HR' &&
          (!user.EmpresaId ||
            request.ProcesoOcupacional.EmpresaId !== user.EmpresaId)
        ) {
          throw new NotFoundException('No se encontró la solicitud de examen.');
        }
        if (request.Cita) {
          throw new ConflictException(
            'Esta solicitud ya tiene una cita programada.',
          );
        }
        if (!slot || !slot.Clinica.Activa) {
          throw new NotFoundException(
            'No se encontró una disponibilidad activa para la clínica.',
          );
        }
        if (slot.Estado !== 'DISPONIBLE' || slot.Cita || slot.InicioEn <= now) {
          throw new ConflictException(
            'Ese horario ya no está disponible. Selecciona otro.',
          );
        }

        const reserved = await transaction.disponibilidad.updateMany({
          where: {
            DisponibilidadId: availabilityId,
            Estado: 'DISPONIBLE',
            InicioEn: { gt: now },
          },
          data: { Estado: 'RESERVADA' },
        });
        if (reserved.count !== 1) {
          throw new ConflictException(
            'Ese horario acaba de ser reservado. Selecciona otro.',
          );
        }

        const appointment = await transaction.cita.create({
          data: {
            SolicitudExamenId: request.SolicitudExamenId,
            DisponibilidadId: slot.DisponibilidadId,
            EstadoCitaId: initialStatus.EstadoCitaId,
            CreadaPorUsuarioId: createdByUserId,
          },
          select: { CitaId: true },
        });

        const appointmentDate = new Intl.DateTimeFormat('es-CO', {
          dateStyle: 'full',
          timeStyle: 'short',
          timeZone: 'America/Bogota',
        }).format(slot.InicioEn);
        const clinicLocation = slot.Clinica.Ciudad
          ? `${slot.Clinica.Nombre}, ${slot.Clinica.Ciudad}`
          : slot.Clinica.Nombre;

        await transaction.notificacion.create({
          data: {
            UsuarioDestinatarioId:
              request.ProcesoOcupacional.Candidato.UsuarioId,
            ProcesoOcupacionalId:
              request.ProcesoOcupacional.ProcesoOcupacionalId,
            CitaId: appointment.CitaId,
            TipoEvento: 'CITA_PROGRAMADA',
            Canal: 'INTERNO',
            Asunto: 'Tu cita de examen fue programada',
            Mensaje: `Tu examen ${request.TipoExamen.Nombre} quedó programado para el ${appointmentDate} en ${clinicLocation}.`,
            Estado: 'ENVIADA',
          },
        });

        const reminderScheduledAt = new Date(
          Math.max(Date.now(), slot.InicioEn.getTime() - 24 * 60 * 60 * 1000),
        );
        await transaction.notificacion.create({
          data: {
            UsuarioDestinatarioId:
              request.ProcesoOcupacional.Candidato.UsuarioId,
            ProcesoOcupacionalId:
              request.ProcesoOcupacional.ProcesoOcupacionalId,
            CitaId: appointment.CitaId,
            TipoEvento: 'RECORDATORIO_CITA',
            Canal: 'EMAIL',
            Asunto: 'Recordatorio de tu cita ocupacional',
            Mensaje: `Te recordamos tu cita ocupacional del ${appointmentDate} en ${clinicLocation}.`,
            Estado: 'PENDIENTE',
            ProgramadaEn: reminderScheduledAt,
          },
        });
        if (
          createdByUserId !== request.ProcesoOcupacional.Candidato.UsuarioId
        ) {
          await transaction.notificacion.create({
            data: {
              UsuarioDestinatarioId: createdByUserId,
              ProcesoOcupacionalId:
                request.ProcesoOcupacional.ProcesoOcupacionalId,
              CitaId: appointment.CitaId,
              TipoEvento: 'RECORDATORIO_CITA',
              Canal: 'INTERNO',
              Asunto: 'Recordatorio de cita programada',
              Mensaje: `La cita de ${request.ProcesoOcupacional.Candidato.Usuario.Nombres} ${request.ProcesoOcupacional.Candidato.Usuario.Apellidos} es el ${appointmentDate} en ${clinicLocation}.`,
              Estado: 'ENVIADA',
              ProgramadaEn: reminderScheduledAt,
            },
          });
        }
        return appointment.CitaId;
      });
    } catch (error) {
      const errorCode =
        typeof error === 'object' && error !== null
          ? (error as { code?: unknown }).code
          : undefined;
      if (errorCode === 'P2002') {
        throw new ConflictException(
          'La solicitud o el horario ya están vinculados a otra cita.',
        );
      }
      throw error;
    }

    const created = await this.prisma.cita.findUnique({
      where: { CitaId: appointmentId },
      select: this.appointmentSelect,
    });
    if (!created) {
      throw new InternalServerErrorException(
        'La cita se creó, pero no se pudo cargar para mostrarla.',
      );
    }
    return this.toListItem(created);
  }

  async cancel(
    appointmentIdInput: string,
    input: CancelAppointmentDto,
    userId: number,
    role: string,
  ) {
    if (!['ADMIN', 'HR', 'CLINIC'].includes(role)) {
      throw new ForbiddenException(
        'Tu perfil no puede cancelar citas programadas.',
      );
    }
    if (!/^[1-9]\d*$/.test(appointmentIdInput)) {
      throw new BadRequestException(
        'El identificador de la cita no es válido.',
      );
    }
    const reason = input.reason.trim();
    if (!reason) {
      throw new BadRequestException('Indica el motivo de cancelación.');
    }

    const appointmentId = BigInt(appointmentIdInput);
    const [user, appointment, cancelledStatus, cancelledRequestStatus] =
      await Promise.all([
        this.prisma.usuario.findUnique({
          where: { UsuarioId: userId },
          select: { EmpresaId: true, ClinicaId: true },
        }),
        this.prisma.cita.findUnique({
          where: { CitaId: appointmentId },
          select: {
            EstadoCita: { select: { Codigo: true } },
            EvaluacionOcupacional: {
              select: { EvaluacionOcupacionalId: true },
            },
            Disponibilidad: {
              select: {
                DisponibilidadId: true,
                Estado: true,
                InicioEn: true,
                ClinicaId: true,
              },
            },
            SolicitudExamen: {
              select: {
                SolicitudExamenId: true,
                EstadoSolicitud: { select: { Codigo: true } },
                ProcesoOcupacional: {
                  select: {
                    EmpresaId: true,
                    ProcesoOcupacionalId: true,
                    Candidato: { select: { UsuarioId: true } },
                  },
                },
              },
            },
          },
        }),
        this.prisma.estadoCita.findUnique({
          where: { Codigo: 'CANCELADA' },
          select: { EstadoCitaId: true },
        }),
        this.prisma.estadoSolicitud.findUnique({
          where: { Codigo: 'CANCELADA' },
          select: { EstadoSolicitudId: true },
        }),
      ]);

    if (!user) throw new NotFoundException('No se encontró el usuario.');
    if (!appointment) throw new NotFoundException('No se encontró la cita.');
    if (
      (role === 'HR' &&
        (!user.EmpresaId ||
          appointment.SolicitudExamen.ProcesoOcupacional.EmpresaId !==
            user.EmpresaId)) ||
      (role === 'CLINIC' &&
        (!user.ClinicaId ||
          appointment.Disponibilidad.ClinicaId !== user.ClinicaId))
    ) {
      throw new NotFoundException('No se encontró la cita en tu organización.');
    }
    if (appointment.EstadoCita.Codigo !== 'PROGRAMADA') {
      throw new BadRequestException(
        'Solo se pueden cancelar citas que estén programadas.',
      );
    }
    if (appointment.SolicitudExamen.EstadoSolicitud.Codigo !== 'SOLICITADA') {
      throw new BadRequestException(
        'La solicitud del examen ya no está activa.',
      );
    }
    if (appointment.Disponibilidad.InicioEn <= new Date()) {
      throw new BadRequestException(
        'No se puede cancelar una cita cuya hora de inicio ya llegó.',
      );
    }
    if (appointment.EvaluacionOcupacional) {
      throw new ConflictException(
        'La cita ya tiene una evaluación registrada.',
      );
    }
    if (!cancelledStatus) {
      throw new InternalServerErrorException(
        'No está configurado el estado CANCELADA para las citas.',
      );
    }
    if (!cancelledRequestStatus) {
      throw new InternalServerErrorException(
        'No está configurado el estado CANCELADA para las solicitudes.',
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      const cancelled = await transaction.cita.updateMany({
        where: {
          CitaId: appointmentId,
          EstadoCita: { Codigo: 'PROGRAMADA' },
        },
        data: {
          EstadoCitaId: cancelledStatus.EstadoCitaId,
          CanceladaEn: new Date(),
          MotivoCancelacion: reason,
        },
      });
      if (cancelled.count !== 1) {
        throw new ConflictException(
          'La cita cambió de estado. Recarga la página antes de continuar.',
        );
      }

      const cancelledRequest = await transaction.solicitudExamen.updateMany({
        where: {
          SolicitudExamenId: appointment.SolicitudExamen.SolicitudExamenId,
          EstadoSolicitud: { Codigo: 'SOLICITADA' },
        },
        data: { EstadoSolicitudId: cancelledRequestStatus.EstadoSolicitudId },
      });
      if (cancelledRequest.count !== 1) {
        throw new ConflictException(
          'La solicitud del examen cambió de estado; no se guardó la cancelación.',
        );
      }

      const released = await transaction.disponibilidad.updateMany({
        where: {
          DisponibilidadId: appointment.Disponibilidad.DisponibilidadId,
          Estado: 'RESERVADA',
        },
        data: { Estado: 'DISPONIBLE' },
      });
      if (released.count !== 1) {
        throw new ConflictException(
          'No se pudo liberar el horario de la cita; no se guardó la cancelación.',
        );
      }

      await transaction.notificacion.updateMany({
        where: {
          CitaId: appointmentId,
          TipoEvento: 'RECORDATORIO_CITA',
          Estado: 'PENDIENTE',
        },
        data: { Estado: 'CANCELADA' },
      });
      await transaction.notificacion.create({
        data: {
          UsuarioDestinatarioId:
            appointment.SolicitudExamen.ProcesoOcupacional.Candidato.UsuarioId,
          ProcesoOcupacionalId:
            appointment.SolicitudExamen.ProcesoOcupacional.ProcesoOcupacionalId,
          CitaId: appointmentId,
          TipoEvento: 'CITA_CANCELADA',
          Canal: 'INTERNO',
          Asunto: 'Tu cita ocupacional fue cancelada',
          Mensaje: `La cita fue cancelada. Motivo: ${reason}`,
          Estado: 'ENVIADA',
        },
      });
    });

    const updated = await this.prisma.cita.findUnique({
      where: { CitaId: appointmentId },
      select: this.appointmentSelect,
    });
    if (!updated) {
      throw new InternalServerErrorException(
        'La cita se canceló, pero no se pudo cargar para mostrarla.',
      );
    }
    return this.toListItem(updated);
  }

  async confirmAttendance(
    appointmentIdInput: string,
    userId: number,
    role: string,
  ) {
    if (role !== 'CLINIC') {
      throw new ForbiddenException(
        'Solo el personal de la clínica puede confirmar la asistencia.',
      );
    }
    if (!/^[1-9]\d*$/.test(appointmentIdInput)) {
      throw new BadRequestException(
        'El identificador de la cita no es válido.',
      );
    }

    const appointmentId = BigInt(appointmentIdInput);
    const [user, appointment] = await Promise.all([
      this.prisma.usuario.findUnique({
        where: { UsuarioId: userId },
        select: { ClinicaId: true },
      }),
      this.prisma.cita.findUnique({
        where: { CitaId: appointmentId },
        select: {
          ConfirmadaEn: true,
          EstadoCita: { select: { Codigo: true } },
          Disponibilidad: {
            select: { ClinicaId: true, InicioEn: true, FinEn: true },
          },
        },
      }),
    ]);
    if (!user?.ClinicaId) {
      throw new NotFoundException('No se encontró la clínica del usuario.');
    }
    if (!appointment) throw new NotFoundException('No se encontró la cita.');
    if (appointment.Disponibilidad.ClinicaId !== user.ClinicaId) {
      throw new NotFoundException('No se encontró la cita en tu clínica.');
    }
    if (appointment.EstadoCita.Codigo !== 'PROGRAMADA') {
      throw new BadRequestException(
        'Solo puedes confirmar la asistencia de una cita programada.',
      );
    }
    if (appointment.ConfirmadaEn) {
      throw new ConflictException(
        'La asistencia de esta cita ya fue confirmada.',
      );
    }
    const now = new Date();
    if (appointment.Disponibilidad.InicioEn > now) {
      throw new BadRequestException(
        'La asistencia solo se confirma desde la hora de inicio programada.',
      );
    }

    const confirmedAt = new Date();
    const updated = await this.prisma.cita.updateMany({
      where: {
        CitaId: appointmentId,
        ConfirmadaEn: null,
        EstadoCita: { Codigo: 'PROGRAMADA' },
      },
      data: { ConfirmadaEn: confirmedAt },
    });
    if (updated.count !== 1) {
      throw new ConflictException(
        'La cita cambió mientras confirmabas la asistencia. Recarga la página.',
      );
    }

    const refreshed = await this.prisma.cita.findUnique({
      where: { CitaId: appointmentId },
      select: this.appointmentSelect,
    });
    if (!refreshed) {
      throw new InternalServerErrorException(
        'La asistencia se confirmó, pero no se pudo cargar la cita.',
      );
    }
    return this.toListItem(refreshed);
  }

  private readonly appointmentSelect = {
    CitaId: true,
    SolicitudExamenId: true,
    ConfirmadaEn: true,
    EstadoCita: { select: { Nombre: true } },
    SolicitudExamen: {
      select: {
        TipoExamen: { select: { Nombre: true } },
        ProcesoOcupacional: {
          select: {
            Candidato: {
              select: {
                TipoDocumento: true,
                NumeroDocumento: true,
                Usuario: { select: { Nombres: true, Apellidos: true } },
              },
            },
            Empresa: { select: { RazonSocial: true } },
          },
        },
      },
    },
    Disponibilidad: {
      select: {
        InicioEn: true,
        FinEn: true,
        Clinica: { select: { Nombre: true, Ciudad: true } },
      },
    },
  } as const;

  private toListItem(appointment: {
    CitaId: bigint;
    SolicitudExamenId: bigint;
    ConfirmadaEn: Date | null;
    EstadoCita: { Nombre: string };
    SolicitudExamen: {
      TipoExamen: { Nombre: string };
      ProcesoOcupacional: {
        Candidato: {
          TipoDocumento: string;
          NumeroDocumento: string;
          Usuario: { Nombres: string; Apellidos: string };
        };
        Empresa: { RazonSocial: string };
      };
    };
    Disponibilidad: {
      InicioEn: Date;
      FinEn: Date;
      Clinica: { Nombre: string; Ciudad: string | null };
    };
  }): AppointmentListItemDto {
    const candidate = appointment.SolicitudExamen.ProcesoOcupacional.Candidato;
    const availability = appointment.Disponibilidad;
    return {
      id: appointment.CitaId.toString(),
      examRequestId: appointment.SolicitudExamenId.toString(),
      candidateName:
        `${candidate.Usuario.Nombres} ${candidate.Usuario.Apellidos}`.trim(),
      document: `${candidate.TipoDocumento} ${candidate.NumeroDocumento}`,
      company:
        appointment.SolicitudExamen.ProcesoOcupacional.Empresa.RazonSocial,
      examType: appointment.SolicitudExamen.TipoExamen.Nombre,
      clinic: availability.Clinica.Nombre,
      city: availability.Clinica.Ciudad,
      startsAt: availability.InicioEn.toISOString(),
      endsAt: availability.FinEn.toISOString(),
      confirmedAt: appointment.ConfirmadaEn?.toISOString() ?? null,
      status: appointment.EstadoCita.Nombre,
    };
  }
}

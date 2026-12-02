import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { CitasService } from './citas.service';

describe('CitasService.cancel', () => {
  const transaction = {
    cita: { updateMany: jest.fn() },
    disponibilidad: { updateMany: jest.fn() },
    solicitudExamen: { updateMany: jest.fn() },
    notificacion: { updateMany: jest.fn(), create: jest.fn() },
  };
  const prisma = {
    usuario: { findUnique: jest.fn() },
    cita: { findUnique: jest.fn() },
    estadoCita: { findUnique: jest.fn() },
    estadoSolicitud: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  let service: CitasService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(transaction));
    service = new CitasService(prisma as unknown as PrismaService);
  });

  it('cancela una cita futura, libera el horario y anula el recordatorio', async () => {
    const appointmentId = 21n;
    const availabilityId = 9n;
    prisma.usuario.findUnique.mockResolvedValue({
      EmpresaId: null,
      ClinicaId: 3,
    });
    prisma.estadoCita.findUnique.mockResolvedValue({ EstadoCitaId: 3 });
    prisma.estadoSolicitud.findUnique.mockResolvedValue({
      EstadoSolicitudId: 2,
    });
    prisma.cita.findUnique
      .mockResolvedValueOnce({
        EstadoCita: { Codigo: 'PROGRAMADA' },
        EvaluacionOcupacional: null,
        Disponibilidad: {
          DisponibilidadId: availabilityId,
          InicioEn: new Date(Date.now() + 60_000),
          ClinicaId: 3,
        },
        SolicitudExamen: {
          SolicitudExamenId: 16n,
          EstadoSolicitud: { Codigo: 'SOLICITADA' },
          ProcesoOcupacional: {
            EmpresaId: 7,
            ProcesoOcupacionalId: 15n,
            Candidato: { UsuarioId: 42 },
          },
        },
      })
      .mockResolvedValueOnce({
        CitaId: appointmentId,
        SolicitudExamenId: 16n,
        EstadoCita: { Nombre: 'Cancelada' },
        SolicitudExamen: {
          TipoExamen: { Nombre: 'Ingreso' },
          ProcesoOcupacional: {
            Candidato: {
              TipoDocumento: 'CC',
              NumeroDocumento: '123',
              Usuario: { Nombres: 'Ana', Apellidos: 'Prueba' },
            },
            Empresa: { RazonSocial: 'Empresa Demo' },
          },
        },
        Disponibilidad: {
          InicioEn: new Date(Date.now() + 60_000),
          FinEn: new Date(Date.now() + 3_600_000),
          Clinica: { Nombre: 'Clínica Demo', Ciudad: 'Medellín' },
        },
      });
    transaction.cita.updateMany.mockResolvedValue({ count: 1 });
    transaction.solicitudExamen.updateMany.mockResolvedValue({ count: 1 });
    transaction.disponibilidad.updateMany.mockResolvedValue({ count: 1 });
    transaction.notificacion.updateMany.mockResolvedValue({ count: 1 });
    transaction.notificacion.create.mockResolvedValue({});

    const result = await service.cancel(
      appointmentId.toString(),
      { reason: 'Cambio de agenda' },
      5,
      'CLINIC',
    );

    expect(result.status).toBe('Cancelada');
    expect(transaction.cita.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { CitaId: appointmentId, EstadoCita: { Codigo: 'PROGRAMADA' } },
        data: expect.objectContaining({
          EstadoCitaId: 3,
          MotivoCancelacion: 'Cambio de agenda',
        }),
      }),
    );
    expect(transaction.disponibilidad.updateMany).toHaveBeenCalledWith({
      where: { DisponibilidadId: availabilityId, Estado: 'RESERVADA' },
      data: { Estado: 'DISPONIBLE' },
    });
    expect(transaction.solicitudExamen.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          SolicitudExamenId: 16n,
          EstadoSolicitud: { Codigo: 'SOLICITADA' },
        },
        data: { EstadoSolicitudId: 2 },
      }),
    );
    expect(transaction.notificacion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ TipoEvento: 'RECORDATORIO_CITA' }),
        data: { Estado: 'CANCELADA' },
      }),
    );
    expect(transaction.notificacion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          UsuarioDestinatarioId: 42,
          TipoEvento: 'CITA_CANCELADA',
        }),
      }),
    );
  });

  it('rechaza cancelaciones de otros roles', async () => {
    await expect(
      service.cancel('21', { reason: 'Motivo' }, 5, 'CANDIDATE'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.cita.findUnique).not.toHaveBeenCalled();
  });

  it('oculta a RR. HH. las citas de otra empresa', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      EmpresaId: 4,
      ClinicaId: null,
    });
    prisma.estadoCita.findUnique.mockResolvedValue({ EstadoCitaId: 3 });
    prisma.estadoSolicitud.findUnique.mockResolvedValue({
      EstadoSolicitudId: 2,
    });
    prisma.cita.findUnique.mockResolvedValue({
      EstadoCita: { Codigo: 'PROGRAMADA' },
      EvaluacionOcupacional: null,
      Disponibilidad: {
        DisponibilidadId: 9n,
        InicioEn: new Date(Date.now() + 60_000),
        ClinicaId: 3,
      },
      SolicitudExamen: {
        SolicitudExamenId: 16n,
        EstadoSolicitud: { Codigo: 'SOLICITADA' },
        ProcesoOcupacional: {
          EmpresaId: 7,
          ProcesoOcupacionalId: 15n,
          Candidato: { UsuarioId: 42 },
        },
      },
    });

    await expect(
      service.cancel('21', { reason: 'Motivo' }, 5, 'HR'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza cancelar una cita que ya inició', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      EmpresaId: 7,
      ClinicaId: null,
    });
    prisma.estadoCita.findUnique.mockResolvedValue({ EstadoCitaId: 3 });
    prisma.estadoSolicitud.findUnique.mockResolvedValue({
      EstadoSolicitudId: 2,
    });
    prisma.cita.findUnique.mockResolvedValue({
      EstadoCita: { Codigo: 'PROGRAMADA' },
      EvaluacionOcupacional: null,
      Disponibilidad: {
        DisponibilidadId: 9n,
        InicioEn: new Date(Date.now() - 60_000),
        ClinicaId: 3,
      },
      SolicitudExamen: {
        SolicitudExamenId: 16n,
        EstadoSolicitud: { Codigo: 'SOLICITADA' },
        ProcesoOcupacional: {
          EmpresaId: 7,
          ProcesoOcupacionalId: 15n,
          Candidato: { UsuarioId: 42 },
        },
      },
    });

    await expect(
      service.cancel('21', { reason: 'Motivo' }, 5, 'HR'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('CitasService.confirmAttendance', () => {
  const prisma = {
    usuario: { findUnique: jest.fn() },
    cita: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  let service: CitasService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CitasService(prisma as unknown as PrismaService);
  });

  it('confirma la asistencia desde el inicio programado y devuelve la cita actualizada', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ClinicaId: 3 });
    prisma.cita.findUnique
      .mockResolvedValueOnce({
        ConfirmadaEn: null,
        EstadoCita: { Codigo: 'PROGRAMADA' },
        Disponibilidad: {
          ClinicaId: 3,
          InicioEn: new Date(Date.now() - 3_600_000),
          FinEn: new Date(Date.now() - 60_000),
        },
      })
      .mockResolvedValueOnce({
        CitaId: 21n,
        SolicitudExamenId: 16n,
        ConfirmadaEn: new Date(),
        EstadoCita: { Nombre: 'Programada' },
        SolicitudExamen: {
          TipoExamen: { Nombre: 'Ingreso' },
          ProcesoOcupacional: {
            Candidato: {
              TipoDocumento: 'CC',
              NumeroDocumento: '123',
              Usuario: { Nombres: 'Ana', Apellidos: 'Prueba' },
            },
            Empresa: { RazonSocial: 'Empresa Demo' },
          },
        },
        Disponibilidad: {
          InicioEn: new Date(Date.now() - 3_600_000),
          FinEn: new Date(Date.now() - 60_000),
          Clinica: { Nombre: 'Clínica Demo', Ciudad: 'Medellín' },
        },
      });
    prisma.cita.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.confirmAttendance('21', 5, 'CLINIC');

    expect(result.candidateName).toBe('Ana Prueba');
    expect(result.confirmedAt).toEqual(expect.any(String));
    expect(prisma.cita.updateMany).toHaveBeenCalledWith({
      where: {
        CitaId: 21n,
        ConfirmadaEn: null,
        EstadoCita: { Codigo: 'PROGRAMADA' },
      },
      data: { ConfirmadaEn: expect.any(Date) },
    });
  });

  it('rechaza confirmar asistencia desde otro rol', async () => {
    await expect(
      service.confirmAttendance('21', 5, 'DOCTOR'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.cita.findUnique).not.toHaveBeenCalled();
  });

  it('oculta citas de otra clínica', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ClinicaId: 8 });
    prisma.cita.findUnique.mockResolvedValue({
      ConfirmadaEn: null,
      EstadoCita: { Codigo: 'PROGRAMADA' },
      Disponibilidad: {
        ClinicaId: 3,
        InicioEn: new Date(Date.now() - 60_000),
        FinEn: new Date(Date.now() + 60_000),
      },
    });

    await expect(
      service.confirmAttendance('21', 5, 'CLINIC'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.cita.updateMany).not.toHaveBeenCalled();
  });

  it('solo permite confirmar dentro del horario de la cita', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ClinicaId: 3 });
    prisma.cita.findUnique.mockResolvedValue({
      ConfirmadaEn: null,
      EstadoCita: { Codigo: 'PROGRAMADA' },
      Disponibilidad: {
        ClinicaId: 3,
        InicioEn: new Date(Date.now() + 60_000),
        FinEn: new Date(Date.now() + 3_600_000),
      },
    });

    await expect(
      service.confirmAttendance('21', 5, 'CLINIC'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.cita.updateMany).not.toHaveBeenCalled();
  });
});

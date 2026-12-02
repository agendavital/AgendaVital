import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { EvaluacionesService } from './evaluaciones.service';

describe('EvaluacionesService', () => {
  const prisma = {
    profesional: {
      findFirst: jest.fn<() => Promise<unknown>>(),
    },
    cita: {
      findUnique: jest.fn<() => Promise<unknown>>(),
    },
    conceptoOcupacional: {
      findUnique: jest.fn<() => Promise<unknown>>(),
    },
    estadoCita: {
      findUnique: jest.fn<() => Promise<unknown>>(),
    },
    $transaction: jest.fn<() => Promise<unknown>>(),
  };

  let service: EvaluacionesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EvaluacionesService(prisma as unknown as PrismaService);
  });

  it('no permite que un rol distinto de medico confirme la recepcion del perfil', async () => {
    await expect(
      service.acknowledgeWorkplaceProfile('12', 7, 'ADMIN'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.profesional.findFirst).not.toHaveBeenCalled();
  });

  it('impide registrar un resultado si la empresa aun no registra el perfil del cargo', async () => {
    prisma.profesional.findFirst.mockResolvedValue({
      ProfesionalId: 3,
      ClinicaId: 2,
    });
    prisma.cita.findUnique.mockResolvedValue({
      CitaId: 12n,
      ConfirmadaEn: new Date('2020-01-01T12:00:00.000Z'),
      EstadoCita: { Codigo: 'PROGRAMADA' },
      EvaluacionOcupacional: null,
      Disponibilidad: {
        FinEn: new Date('2020-01-01T12:00:00.000Z'),
        ClinicaId: 2,
        ProfesionalId: null,
      },
      SolicitudExamen: {
        ProcesoOcupacional: { PerfilCargo: null },
      },
    });
    prisma.conceptoOcupacional.findUnique.mockResolvedValue({
      ConceptoOcupacionalId: 1,
    });
    prisma.estadoCita.findUnique.mockResolvedValue({ EstadoCitaId: 2 });

    await expect(
      service.create(
        {
          citaId: '12',
          conceptoOcupacionalId: 1,
          resultadoResumen: 'Evaluación ocupacional realizada.',
          tomaMedicamentos: false,
          medicamentosRevisados: true,
          medicamentos: [],
        },
        7,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requiere asistencia confirmada antes de registrar la evaluación', async () => {
    prisma.profesional.findFirst.mockResolvedValue({
      ProfesionalId: 3,
      ClinicaId: 2,
    });
    prisma.cita.findUnique.mockResolvedValue({
      CitaId: 12n,
      ConfirmadaEn: null,
      EstadoCita: { Codigo: 'PROGRAMADA' },
      EvaluacionOcupacional: null,
      Disponibilidad: {
        FinEn: new Date('2020-01-01T12:00:00.000Z'),
        ClinicaId: 2,
        ProfesionalId: null,
      },
      SolicitudExamen: {
        ProcesoOcupacional: { PerfilCargo: null },
      },
    });
    prisma.conceptoOcupacional.findUnique.mockResolvedValue({
      ConceptoOcupacionalId: 1,
    });
    prisma.estadoCita.findUnique.mockResolvedValue({ EstadoCitaId: 2 });

    await expect(
      service.create(
        {
          citaId: '12',
          conceptoOcupacionalId: 1,
          resultadoResumen: 'Evaluación ocupacional realizada.',
          tomaMedicamentos: false,
          medicamentosRevisados: true,
          medicamentos: [],
        },
        7,
      ),
    ).rejects.toThrow(
      'La clínica debe confirmar la asistencia antes de registrar la evaluación.',
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

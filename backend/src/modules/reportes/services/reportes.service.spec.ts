import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { ReportesService } from './reportes.service';

describe('ReportesService', () => {
  const prisma = {
    usuario: {
      findUnique: jest.fn<() => Promise<unknown>>(),
    },
    cita: {
      count: jest.fn<() => Promise<number>>(),
      groupBy: jest.fn<() => Promise<unknown[]>>(),
    },
    solicitudExamen: {
      count: jest.fn<() => Promise<number>>(),
      groupBy: jest.fn<() => Promise<unknown[]>>(),
    },
    evaluacionOcupacional: {
      count: jest.fn<() => Promise<number>>(),
    },
    procesoOcupacional: {
      count: jest.fn<() => Promise<number>>(),
    },
    estadoCita: {
      findMany: jest.fn<() => Promise<unknown[]>>(),
    },
    tipoExamen: {
      findMany: jest.fn<() => Promise<unknown[]>>(),
    },
  };

  let service: ReportesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReportesService(prisma as unknown as PrismaService);
  });

  it('calcula los indicadores de RR. HH. dentro del alcance de su empresa', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      EmpresaId: 24,
      ClinicaId: null,
      Candidato: null,
    });
    prisma.cita.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);
    prisma.solicitudExamen.count.mockResolvedValue(5);
    prisma.evaluacionOcupacional.count.mockResolvedValue(1);
    prisma.procesoOcupacional.count.mockResolvedValue(4);
    prisma.cita.groupBy.mockResolvedValue([
      { EstadoCitaId: 2, _count: { _all: 3 } },
    ]);
    prisma.solicitudExamen.groupBy.mockResolvedValue([
      { TipoExamenId: 7, _count: { _all: 5 } },
    ]);
    prisma.estadoCita.findMany.mockResolvedValue([
      { EstadoCitaId: 2, Codigo: 'PROGRAMADA', Nombre: 'Programada' },
    ]);
    prisma.tipoExamen.findMany.mockResolvedValue([
      { TipoExamenId: 7, Nombre: 'Ingreso' },
    ]);

    const summary = await service.getSummary(17, 'HR');

    expect(summary.metrics).toEqual({
      totalAppointments: 3,
      upcomingAppointments: 2,
      completedAppointments: 1,
      totalExamRequests: 5,
      totalEvaluations: 1,
      totalProcesses: 4,
    });
    expect(prisma.cita.count).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          SolicitudExamen: {
            is: { ProcesoOcupacional: { is: { EmpresaId: 24 } } },
          },
        },
      }),
    );
    expect(prisma.procesoOcupacional.count).toHaveBeenCalledWith({
      where: { EmpresaId: 24 },
    });
  });
});

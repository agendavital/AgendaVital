import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { DocumentosService } from './documentos.service';

describe('DocumentosService', () => {
  const prisma = {
    usuario: {
      findUnique: jest.fn<() => Promise<unknown>>(),
    },
    procesoOcupacional: {
      findMany: jest.fn<() => Promise<unknown[]>>(),
      findFirst: jest.fn<() => Promise<unknown>>(),
    },
    tipoDocumento: {
      findMany: jest.fn<() => Promise<unknown[]>>(),
    },
    documentoProceso: {
      findUnique: jest.fn<() => Promise<unknown>>(),
      update: jest.fn<() => Promise<unknown>>(),
    },
    estadoDocumento: {
      findUnique: jest.fn<() => Promise<unknown>>(),
    },
  };

  let service: DocumentosService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DocumentosService(prisma as unknown as PrismaService);
  });

  it('limita las opciones de RR. HH. a los procesos de su empresa', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      EmpresaId: 24,
      ClinicaId: null,
      Candidato: null,
    });
    prisma.procesoOcupacional.findMany.mockResolvedValue([]);
    prisma.tipoDocumento.findMany.mockResolvedValue([]);

    await service.getOptions(17, 'HR');

    expect(prisma.procesoOcupacional.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { EmpresaId: 24 } }),
    );
  });

  it('impide descargar un documento de otra empresa', async () => {
    prisma.documentoProceso.findUnique.mockResolvedValue({
      NombreArchivo: 'informe.pdf',
      UbicacionSegura: '68e0a1d6-6a7b-4e11-bd1d-d93e7c98b310.pdf',
      TipoMime: 'application/pdf',
      ProcesoOcupacionalId: 91n,
    });
    prisma.usuario.findUnique.mockResolvedValue({
      EmpresaId: 24,
      ClinicaId: null,
      Candidato: null,
    });
    prisma.procesoOcupacional.findFirst.mockResolvedValue(null);

    await expect(service.download('4', 17, 'HR')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.procesoOcupacional.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ProcesoOcupacionalId: 91n,
          EmpresaId: 24,
        },
      }),
    );
  });

  it('no permite que un candidato revise documentos', async () => {
    await expect(
      service.review('4', { estado: 'APROBADO' }, 17, 'CANDIDATE'),
    ).rejects.toThrow(
      'Solo administración o RR. HH. puede revisar documentos.',
    );
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });
});

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { ReviewDocumentDto } from '../dto/review-document.dto';

interface UploadedDocumentFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

interface UploadDocumentInput {
  processId: string;
  typeDocumentId: string;
  expiresAt?: string;
}

const DOCUMENT_STORAGE_PATH = resolve(
  process.env.DOCUMENT_STORAGE_PATH ??
    join(process.cwd(), 'storage', 'documents'),
);

const ACCEPTED_FILES = {
  'application/pdf': {
    extension: '.pdf',
    matches: (buffer: Buffer) => buffer.subarray(0, 5).toString() === '%PDF-',
  },
  'image/png': {
    extension: '.png',
    matches: (buffer: Buffer) =>
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  'image/jpeg': {
    extension: '.jpg',
    matches: (buffer: Buffer) =>
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff,
  },
} as const;

@Injectable()
export class DocumentosService {
  constructor(private readonly prisma: PrismaService) {}

  async getOptions(userId: number, role: string) {
    const user = await this.getUserScope(userId);
    if (!user)
      return { canUpload: false, canReview: false, processes: [], types: [] };

    const canUpload = ['ADMIN', 'HR', 'CANDIDATE'].includes(role);
    if (!canUpload) {
      return { canUpload: false, canReview: false, processes: [], types: [] };
    }

    const processWhere = this.processScope(user, role);
    const [processes, types] = await Promise.all([
      this.prisma.procesoOcupacional.findMany({
        where: processWhere,
        orderBy: [{ FechaInicio: 'desc' }, { ProcesoOcupacionalId: 'desc' }],
        select: {
          ProcesoOcupacionalId: true,
          Candidato: {
            select: {
              TipoDocumento: true,
              NumeroDocumento: true,
              Usuario: { select: { Nombres: true, Apellidos: true } },
            },
          },
          Empresa: { select: { RazonSocial: true } },
          EstadoProceso: { select: { Nombre: true } },
        },
      }),
      this.prisma.tipoDocumento.findMany({
        where: { Activo: true },
        orderBy: { Nombre: 'asc' },
        select: {
          TipoDocumentoId: true,
          Nombre: true,
          EsObligatorio: true,
          RequiereVencimiento: true,
        },
      }),
    ]);

    return {
      canUpload: true,
      canReview: role === 'ADMIN' || role === 'HR',
      processes: processes.map((process) => ({
        id: process.ProcesoOcupacionalId.toString(),
        candidate:
          `${process.Candidato.Usuario.Nombres} ${process.Candidato.Usuario.Apellidos}`.trim(),
        document: `${process.Candidato.TipoDocumento} ${process.Candidato.NumeroDocumento}`,
        company: process.Empresa.RazonSocial,
        status: process.EstadoProceso.Nombre,
      })),
      types: types.map((type) => ({
        id: type.TipoDocumentoId,
        name: type.Nombre,
        required: type.EsObligatorio,
        requiresExpiration: type.RequiereVencimiento,
      })),
    };
  }

  async findAll(userId: number, role: string) {
    const user = await this.getUserScope(userId);
    if (!user) return [];

    const documents = await this.prisma.documentoProceso.findMany({
      where: { ProcesoOcupacional: { is: this.processScope(user, role) } },
      orderBy: [{ CreadoEn: 'desc' }, { DocumentoProcesoId: 'desc' }],
      select: {
        DocumentoProcesoId: true,
        NombreArchivo: true,
        TipoMime: true,
        TamanoBytes: true,
        FechaVencimiento: true,
        CreadoEn: true,
        RevisadoEn: true,
        ObservacionRevision: true,
        TipoDocumento: { select: { Nombre: true } },
        EstadoDocumento: { select: { Codigo: true, Nombre: true } },
        ProcesoOcupacional: {
          select: {
            Empresa: { select: { RazonSocial: true } },
            Candidato: {
              select: {
                Usuario: { select: { Nombres: true, Apellidos: true } },
              },
            },
          },
        },
      },
    });

    return documents.map((document) => ({
      id: document.DocumentoProcesoId.toString(),
      fileName: document.NombreArchivo,
      mimeType: document.TipoMime,
      sizeBytes: document.TamanoBytes.toString(),
      type: document.TipoDocumento.Nombre,
      status: document.EstadoDocumento.Nombre,
      statusCode: document.EstadoDocumento.Codigo,
      createdAt: document.CreadoEn.toISOString(),
      expiresAt: document.FechaVencimiento?.toISOString().slice(0, 10) ?? null,
      reviewedAt: document.RevisadoEn?.toISOString() ?? null,
      reviewNote: document.ObservacionRevision,
      candidateName:
        `${document.ProcesoOcupacional.Candidato.Usuario.Nombres} ${document.ProcesoOcupacional.Candidato.Usuario.Apellidos}`.trim(),
      company: document.ProcesoOcupacional.Empresa.RazonSocial,
    }));
  }

  async upload(
    userId: number,
    role: string,
    input: UploadDocumentInput,
    file?: UploadedDocumentFile,
  ) {
    if (!['ADMIN', 'HR', 'CANDIDATE'].includes(role)) {
      throw new ForbiddenException('Tu perfil no puede subir documentos.');
    }
    if (!file?.buffer?.length) {
      throw new BadRequestException('Selecciona un archivo para subir.');
    }
    if (file.size > 10_000_000) {
      throw new BadRequestException('El archivo no puede superar 10 MB.');
    }
    if (!/^[1-9]\d*$/.test(input.processId ?? '')) {
      throw new BadRequestException('Selecciona un proceso válido.');
    }
    if (!/^[1-9]\d*$/.test(input.typeDocumentId ?? '')) {
      throw new BadRequestException('Selecciona un tipo de documento válido.');
    }

    const user = await this.getUserScope(userId);
    if (!user) throw new NotFoundException('No se encontró el usuario.');
    const processId = BigInt(input.processId);
    const process = await this.assertProcessAccess(processId, user, role);
    if (['FINALIZADO', 'CANCELADO'].includes(process.EstadoProceso.Codigo)) {
      throw new BadRequestException(
        'No se pueden agregar documentos a un proceso cerrado.',
      );
    }

    const [documentType, pendingStatus] = await Promise.all([
      this.prisma.tipoDocumento.findFirst({
        where: { TipoDocumentoId: Number(input.typeDocumentId), Activo: true },
        select: {
          TipoDocumentoId: true,
          RequiereVencimiento: true,
        },
      }),
      this.prisma.estadoDocumento.findUnique({
        where: { Codigo: 'PENDIENTE_REVISION' },
        select: { EstadoDocumentoId: true },
      }),
    ]);
    if (!documentType) {
      throw new BadRequestException('El tipo de documento no está disponible.');
    }
    if (!pendingStatus) {
      throw new InternalServerErrorException(
        'No están configurados los estados del catálogo de documentos.',
      );
    }

    const expiresAt = this.parseExpiration(input.expiresAt);
    if (documentType.RequiereVencimiento && !expiresAt) {
      throw new BadRequestException(
        'Indica la fecha de vencimiento del documento.',
      );
    }

    const fileType =
      ACCEPTED_FILES[file.mimetype as keyof typeof ACCEPTED_FILES];
    if (!fileType || !fileType.matches(file.buffer)) {
      throw new BadRequestException(
        'Solo se permiten archivos PDF, PNG o JPG válidos.',
      );
    }

    const originalName = basename(file.originalname.replaceAll('\\', '/'))
      .split('')
      .filter((character) => {
        const code = character.charCodeAt(0);
        return code >= 32 && code !== 127;
      })
      .join('')
      .trim()
      .slice(0, 260);
    if (!originalName) {
      throw new BadRequestException('El nombre del archivo no es válido.');
    }

    await mkdir(DOCUMENT_STORAGE_PATH, { recursive: true });
    const storageKey = `${randomUUID()}${fileType.extension}`;
    const storagePath = join(DOCUMENT_STORAGE_PATH, storageKey);
    await writeFile(storagePath, file.buffer, { flag: 'wx' });

    try {
      const document = await this.prisma.documentoProceso.create({
        data: {
          ProcesoOcupacionalId: processId,
          TipoDocumentoId: documentType.TipoDocumentoId,
          EstadoDocumentoId: pendingStatus.EstadoDocumentoId,
          NombreArchivo: originalName,
          UbicacionSegura: storageKey,
          TipoMime: file.mimetype,
          TamanoBytes: BigInt(file.size),
          FechaVencimiento: expiresAt,
          SubidoPorUsuarioId: userId,
        },
        select: { DocumentoProcesoId: true },
      });
      return {
        id: document.DocumentoProcesoId.toString(),
        message: 'Documento cargado y enviado a revisión.',
      };
    } catch (error) {
      await rm(storagePath, { force: true });
      throw error;
    }
  }

  async download(documentIdInput: string, userId: number, role: string) {
    if (!/^[1-9]\d*$/.test(documentIdInput)) {
      throw new BadRequestException(
        'El identificador del documento no es válido.',
      );
    }
    const document = await this.prisma.documentoProceso.findUnique({
      where: { DocumentoProcesoId: BigInt(documentIdInput) },
      select: {
        NombreArchivo: true,
        UbicacionSegura: true,
        TipoMime: true,
        ProcesoOcupacionalId: true,
      },
    });
    if (!document) throw new NotFoundException('No se encontró el documento.');

    const user = await this.getUserScope(userId);
    if (!user) throw new NotFoundException('No se encontró el documento.');
    await this.assertProcessAccess(document.ProcesoOcupacionalId, user, role);

    if (
      basename(document.UbicacionSegura) !== document.UbicacionSegura ||
      !/^[0-9a-f-]{36}\.(pdf|png|jpg)$/.test(document.UbicacionSegura)
    ) {
      throw new InternalServerErrorException(
        'La ubicación del archivo no es válida.',
      );
    }
    try {
      const buffer = await readFile(
        join(DOCUMENT_STORAGE_PATH, document.UbicacionSegura),
      );
      return {
        fileName: document.NombreArchivo,
        mimeType: document.TipoMime,
        buffer,
      };
    } catch {
      throw new NotFoundException(
        'El archivo ya no está disponible en el almacenamiento.',
      );
    }
  }

  async review(
    documentIdInput: string,
    input: ReviewDocumentDto,
    userId: number,
    role: string,
  ) {
    if (!['ADMIN', 'HR'].includes(role)) {
      throw new ForbiddenException(
        'Solo administración o RR. HH. puede revisar documentos.',
      );
    }
    if (input.estado === 'RECHAZADO' && !input.observacion?.trim()) {
      throw new BadRequestException(
        'Indica el motivo cuando rechaces un documento.',
      );
    }
    if (!/^[1-9]\d*$/.test(documentIdInput)) {
      throw new BadRequestException(
        'El identificador del documento no es válido.',
      );
    }
    const user = await this.getUserScope(userId);
    if (!user) throw new NotFoundException('No se encontró el documento.');

    const documentId = BigInt(documentIdInput);
    const document = await this.prisma.documentoProceso.findUnique({
      where: { DocumentoProcesoId: documentId },
      select: { ProcesoOcupacionalId: true },
    });
    if (!document) throw new NotFoundException('No se encontró el documento.');
    await this.assertProcessAccess(document.ProcesoOcupacionalId, user, role);

    const state = await this.prisma.estadoDocumento.findUnique({
      where: { Codigo: input.estado },
      select: { EstadoDocumentoId: true, Nombre: true },
    });
    if (!state) {
      throw new InternalServerErrorException(
        'No está configurado el estado de revisión.',
      );
    }
    await this.prisma.documentoProceso.update({
      where: { DocumentoProcesoId: documentId },
      data: {
        EstadoDocumentoId: state.EstadoDocumentoId,
        RevisadoPorUsuarioId: userId,
        RevisadoEn: new Date(),
        ObservacionRevision: input.observacion?.trim() || null,
      },
    });
    return { message: `Documento marcado como ${state.Nombre.toLowerCase()}.` };
  }

  private async getUserScope(userId: number) {
    return this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: {
        EmpresaId: true,
        ClinicaId: true,
        Candidato: { select: { CandidatoId: true } },
      },
    });
  }

  private processScope(
    user: NonNullable<Awaited<ReturnType<DocumentosService['getUserScope']>>>,
    role: string,
  ): Prisma.ProcesoOcupacionalWhereInput {
    if (role === 'ADMIN') return {};
    if (role === 'HR') return { EmpresaId: user.EmpresaId ?? -1 };
    if (role === 'CANDIDATE') {
      return { CandidatoId: user.Candidato?.CandidatoId ?? -1 };
    }
    if (role === 'CLINIC' || role === 'DOCTOR') {
      return {
        SolicitudExamen: {
          some: {
            Cita: {
              is: {
                Disponibilidad: { is: { ClinicaId: user.ClinicaId ?? -1 } },
              },
            },
          },
        },
      };
    }
    return { ProcesoOcupacionalId: -1n };
  }

  private async assertProcessAccess(
    processId: bigint,
    user: NonNullable<Awaited<ReturnType<DocumentosService['getUserScope']>>>,
    role: string,
  ) {
    const process = await this.prisma.procesoOcupacional.findFirst({
      where: {
        ProcesoOcupacionalId: processId,
        ...this.processScope(user, role),
      },
      select: {
        ProcesoOcupacionalId: true,
        EstadoProceso: { select: { Codigo: true } },
      },
    });
    if (!process)
      throw new NotFoundException('No se encontró el proceso autorizado.');
    return process;
  }

  private parseExpiration(value?: string): Date | null {
    if (!value) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('La fecha de vencimiento no es válida.');
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('La fecha de vencimiento no es válida.');
    }
    if (date.getTime() < new Date().setUTCHours(0, 0, 0, 0)) {
      throw new BadRequestException(
        'La fecha de vencimiento no puede estar en el pasado.',
      );
    }
    return date;
  }
}

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { CreateProcessDto } from '../dto/create-process.dto';
import { ProcessListItemDto } from '../dto/process-list-item.dto';
import { UpsertPerfilCargoDto } from '../dto/upsert-perfil-cargo.dto';
import {
  WorkplaceProfileResponseDto,
  WorkplaceProfileSaveResultDto,
} from '../dto/workplace-profile-response.dto';

@Injectable()
export class ProcessesService {
  constructor(private readonly prisma: PrismaService) {}

  async getWorkplaceProfile(
    processIdInput: string,
    userId: number,
    role: string,
  ): Promise<WorkplaceProfileResponseDto | null> {
    const processId = this.parseProcessId(processIdInput);
    await this.assertProcessAccess(processId, userId, role);
    const profile = await this.prisma.perfilCargo.findUnique({
      where: { ProcesoOcupacionalId: processId },
      select: {
        NombreCargo: true,
        FuncionesResponsabilidades: true,
        HabilidadesCompetencias: true,
        RequisitosFisicosMentales: true,
        RiesgosLaborales: true,
        MedidasPreventivas: true,
        IndicadoresEpidemiologicos: true,
        MatrizPeligrosRiesgos: true,
        EstudiosTecnicos: true,
        IndicadoresBiologicos: true,
        RegistradoEn: true,
      },
    });

    if (!profile) return null;
    return {
      nombreCargo: profile.NombreCargo,
      funcionesResponsabilidades: profile.FuncionesResponsabilidades,
      habilidadesCompetencias: profile.HabilidadesCompetencias,
      requisitosFisicosMentales: profile.RequisitosFisicosMentales,
      riesgosLaborales: profile.RiesgosLaborales,
      medidasPreventivas: profile.MedidasPreventivas,
      indicadoresEpidemiologicos: profile.IndicadoresEpidemiologicos,
      matrizPeligrosRiesgos: profile.MatrizPeligrosRiesgos,
      estudiosTecnicos: profile.EstudiosTecnicos,
      indicadoresBiologicos: profile.IndicadoresBiologicos,
      registradoEn: profile.RegistradoEn.toISOString(),
    };
  }

  async upsertWorkplaceProfile(
    processIdInput: string,
    input: UpsertPerfilCargoDto,
    userId: number,
    role: string,
  ): Promise<WorkplaceProfileSaveResultDto> {
    const processId = this.parseProcessId(processIdInput);
    await this.assertProcessAccess(processId, userId, role);
    const profileData = {
      NombreCargo: input.nombreCargo.trim(),
      FuncionesResponsabilidades: input.funcionesResponsabilidades.trim(),
      HabilidadesCompetencias: input.habilidadesCompetencias.trim(),
      RequisitosFisicosMentales: input.requisitosFisicosMentales.trim(),
      RiesgosLaborales: input.riesgosLaborales.trim(),
      MedidasPreventivas: input.medidasPreventivas.trim(),
      IndicadoresEpidemiologicos: input.indicadoresEpidemiologicos.trim(),
      MatrizPeligrosRiesgos: input.matrizPeligrosRiesgos.trim(),
      EstudiosTecnicos: input.estudiosTecnicos.trim(),
      IndicadoresBiologicos: input.indicadoresBiologicos.trim(),
    };
    if (Object.values(profileData).some((value) => value.length < 2)) {
      throw new BadRequestException(
        'Completa cada elemento del perfil o escribe “No aplica” cuando corresponda.',
      );
    }
    const profile = await this.prisma.perfilCargo.upsert({
      where: { ProcesoOcupacionalId: processId },
      create: {
        ProcesoOcupacionalId: processId,
        ...profileData,
        RegistradoPorUsuarioId: userId,
      },
      update: {
        ...profileData,
        RegistradoPorUsuarioId: userId,
        RegistradoEn: new Date(),
        RecibidoPorProfesionalId: null,
        RecibidoEn: null,
      },
      select: { RegistradoEn: true },
    });

    return {
      message: 'La información del cargo quedó registrada.',
      registradoEn: profile.RegistradoEn.toISOString(),
    };
  }

  private parseProcessId(value: string): bigint {
    if (!/^[1-9]\d*$/.test(value)) {
      throw new BadRequestException(
        'El identificador del proceso no es válido.',
      );
    }
    return BigInt(value);
  }

  private async assertProcessAccess(
    processId: bigint,
    userId: number,
    role: string,
  ) {
    const user = await this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: { EmpresaId: true },
    });
    const process = await this.prisma.procesoOcupacional.findUnique({
      where: { ProcesoOcupacionalId: processId },
      select: { EmpresaId: true },
    });

    if (
      !user ||
      !process ||
      (role !== 'ADMIN' &&
        (role !== 'HR' || user.EmpresaId !== process.EmpresaId))
    ) {
      throw new NotFoundException('No se encontró el proceso ocupacional.');
    }
  }

  async findAll(userId: number, role: string): Promise<ProcessListItemDto[]> {
    const authUser = await this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: { EmpresaId: true },
    });
    if (!authUser) return [];

    const where =
      role === 'ADMIN'
        ? {}
        : role === 'HR' && authUser.EmpresaId
          ? { EmpresaId: authUser.EmpresaId }
          : { EmpresaId: -1 };

    const processes = await this.prisma.procesoOcupacional.findMany({
      where,
      orderBy: [{ FechaInicio: 'desc' }, { ProcesoOcupacionalId: 'desc' }],
      select: {
        ProcesoOcupacionalId: true,
        FechaInicio: true,
        FechaCierre: true,
        Candidato: {
          select: {
            TipoDocumento: true,
            NumeroDocumento: true,
            Usuario: {
              select: { Nombres: true, Apellidos: true },
            },
          },
        },
        Empresa: { select: { RazonSocial: true } },
        EstadoProceso: { select: { Nombre: true } },
        PerfilCargo: { select: { RecibidoEn: true } },
      },
    });

    return processes.map((process) => ({
      id: process.ProcesoOcupacionalId.toString(),
      candidateName:
        `${process.Candidato.Usuario.Nombres} ${process.Candidato.Usuario.Apellidos}`.trim(),
      documentType: process.Candidato.TipoDocumento,
      documentNumber: process.Candidato.NumeroDocumento,
      company: process.Empresa.RazonSocial,
      status: process.EstadoProceso.Nombre,
      workplaceProfileStatus: !process.PerfilCargo
        ? 'PENDIENTE'
        : process.PerfilCargo.RecibidoEn
          ? 'RECIBIDO'
          : 'REGISTRADO',
      startDate: process.FechaInicio.toISOString().slice(0, 10),
      closeDate: process.FechaCierre?.toISOString().slice(0, 10) ?? null,
    }));
  }

  async getCompanyTracking(userId: number, role: string) {
    if (role !== 'HR') {
      throw new ForbiddenException(
        'El seguimiento empresarial está disponible para cuentas de empresa.',
      );
    }

    const user = await this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: {
        EmpresaId: true,
        Empresa: { select: { Activa: true } },
      },
    });
    if (!user?.EmpresaId || !user.Empresa?.Activa) {
      throw new NotFoundException(
        'La cuenta no está vinculada a una empresa activa.',
      );
    }

    const processes = await this.prisma.procesoOcupacional.findMany({
      where: { EmpresaId: user.EmpresaId },
      orderBy: [{ FechaInicio: 'desc' }, { ProcesoOcupacionalId: 'desc' }],
      select: {
        ProcesoOcupacionalId: true,
        FechaInicio: true,
        FechaCierre: true,
        EstadoProceso: { select: { Nombre: true } },
        Candidato: {
          select: {
            Usuario: { select: { Nombres: true, Apellidos: true } },
          },
        },
        PerfilCargo: {
          select: { RegistradoEn: true, RecibidoEn: true },
        },
        SolicitudExamen: {
          select: {
            Cita: {
              select: {
                EstadoCita: { select: { Nombre: true } },
                Disponibilidad: {
                  select: {
                    InicioEn: true,
                    Clinica: { select: { Nombre: true, Ciudad: true } },
                  },
                },
                EvaluacionOcupacional: {
                  select: { CerradaEn: true },
                },
              },
            },
          },
        },
      },
    });

    return processes.map((process) => {
      const appointments = process.SolicitudExamen.flatMap(({ Cita }) =>
        Cita
          ? [
              {
                status: Cita.EstadoCita.Nombre,
                startsAt: Cita.Disponibilidad.InicioEn.toISOString(),
                clinic: Cita.Disponibilidad.Clinica.Nombre,
                city: Cita.Disponibilidad.Clinica.Ciudad,
                evaluationClosed: Boolean(
                  Cita.EvaluacionOcupacional?.CerradaEn,
                ),
                evaluationRegistered: Boolean(Cita.EvaluacionOcupacional),
              },
            ]
          : [],
      );
      const latestAppointment = appointments.sort(
        (left, right) =>
          new Date(right.startsAt).getTime() -
          new Date(left.startsAt).getTime(),
      )[0];

      return {
        id: process.ProcesoOcupacionalId.toString(),
        candidateName:
          `${process.Candidato.Usuario.Nombres} ${process.Candidato.Usuario.Apellidos}`.trim(),
        status: process.EstadoProceso.Nombre,
        startDate: process.FechaInicio.toISOString().slice(0, 10),
        closeDate: process.FechaCierre?.toISOString().slice(0, 10) ?? null,
        workplaceProfileStatus: !process.PerfilCargo
          ? 'PENDIENTE'
          : process.PerfilCargo.RecibidoEn
            ? 'RECIBIDO'
            : 'REGISTRADO',
        examRequestsCount: process.SolicitudExamen.length,
        appointmentsCount: appointments.length,
        latestAppointment: latestAppointment
          ? {
              startsAt: latestAppointment.startsAt,
              clinic: latestAppointment.clinic,
              city: latestAppointment.city,
              status: latestAppointment.status,
            }
          : null,
        evaluationStatus: appointments.some(
          (appointment) => appointment.evaluationClosed,
        )
          ? 'FINALIZADA'
          : appointments.some((appointment) => appointment.evaluationRegistered)
            ? 'REGISTRADA'
            : 'PENDIENTE',
      };
    });
  }

  async getFormOptions(userId: number, role: string) {
    const authUser = await this.prisma.usuario.findUnique({
      where: { UsuarioId: userId },
      select: { EmpresaId: true },
    });
    if (!authUser) return { candidates: [], companies: [] };

    const candidateWhere =
      role === 'HR'
        ? authUser.EmpresaId
          ? {
              OR: [
                { ProcesoOcupacional: { none: {} } },
                {
                  ProcesoOcupacional: {
                    some: { EmpresaId: authUser.EmpresaId },
                  },
                },
              ],
            }
          : { CandidatoId: -1 }
        : {};
    const companyWhere =
      role === 'HR'
        ? { EmpresaId: authUser.EmpresaId ?? -1, Activa: true }
        : { Activa: true };
    const [candidates, companies] = await Promise.all([
      this.prisma.candidato.findMany({
        where: {
          ...candidateWhere,
          Usuario: { is: { Activo: true } },
        },
        select: {
          CandidatoId: true,
          TipoDocumento: true,
          NumeroDocumento: true,
          Usuario: {
            select: { Nombres: true, Apellidos: true },
          },
        },
      }),
      this.prisma.empresa.findMany({
        where: companyWhere,
        select: {
          EmpresaId: true,
          Nit: true,
          RazonSocial: true,
        },
        orderBy: { RazonSocial: 'asc' },
      }),
    ]);

    return {
      candidates: candidates.map((candidate) => ({
        id: candidate.CandidatoId,
        fullName:
          `${candidate.Usuario.Nombres} ${candidate.Usuario.Apellidos}`.trim(),
        documentType: candidate.TipoDocumento,
        documentNumber: candidate.NumeroDocumento,
      })),
      companies: companies.map((company) => ({
        id: company.EmpresaId,
        nit: company.Nit,
        name: company.RazonSocial,
      })),
    };
  }

  async create(input: CreateProcessDto, createdByUserId: number) {
    const creator = await this.prisma.usuario.findUnique({
      where: { UsuarioId: createdByUserId },
      select: {
        EmpresaId: true,
        UsuarioRol: { select: { Rol: { select: { Codigo: true } } } },
      },
    });
    const isAdmin = creator?.UsuarioRol.some(({ Rol }) =>
      ['ADMINISTRADOR', 'ADMIN'].includes(Rol.Codigo),
    );
    if (!creator) throw new NotFoundException('No se encontró el usuario.');
    if (
      !isAdmin &&
      (!creator.EmpresaId || creator.EmpresaId !== input.companyId)
    ) {
      throw new NotFoundException(
        'No se encontró la empresa asignada a tu perfil.',
      );
    }
    const [candidate, company, initialState] = await Promise.all([
      this.prisma.candidato.findUnique({
        where: { CandidatoId: input.candidateId },
        select: { CandidatoId: true },
      }),
      this.prisma.empresa.findUnique({
        where: { EmpresaId: input.companyId },
        select: { EmpresaId: true, Activa: true },
      }),
      this.prisma.estadoProceso.findUnique({
        where: { Codigo: 'PENDIENTE' },
        select: { EstadoProcesoId: true },
      }),
    ]);

    if (!candidate) {
      throw new NotFoundException('No se encontró el candidato.');
    }

    if (!company) {
      throw new NotFoundException('No se encontró la empresa.');
    }

    if (!company.Activa) {
      throw new BadRequestException('La empresa seleccionada está inactiva.');
    }

    if (!initialState) {
      throw new InternalServerErrorException(
        'No está configurado el estado inicial PENDIENTE.',
      );
    }

    const process = await this.prisma.procesoOcupacional.create({
      data: {
        CandidatoId: input.candidateId,
        EmpresaId: input.companyId,
        EstadoProcesoId: initialState.EstadoProcesoId,
        CreadoPorUsuarioId: createdByUserId,
      },
      select: {
        ProcesoOcupacionalId: true,
        FechaInicio: true,
        Candidato: {
          select: {
            Usuario: {
              select: { Nombres: true, Apellidos: true },
            },
          },
        },
        Empresa: { select: { RazonSocial: true } },
        EstadoProceso: { select: { Nombre: true } },
      },
    });

    return {
      id: process.ProcesoOcupacionalId.toString(),
      candidateName:
        `${process.Candidato.Usuario.Nombres} ${process.Candidato.Usuario.Apellidos}`.trim(),
      company: process.Empresa.RazonSocial,
      status: process.EstadoProceso.Nombre,
      startDate: process.FechaInicio,
    };
  }
}

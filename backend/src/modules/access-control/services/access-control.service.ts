import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { hash } from 'bcryptjs';
import { AuthService } from '../../../auth/auth.service';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { CreateManagedAccountDto } from '../dto/create-managed-account.dto';

const ADMIN_ONLY_PERMISSIONS = [
  'access-control:manage',
  'audit:read',
  'clinic-management:manage',
  'medical-staff:manage',
];
const ROLE_PERMISSION_POLICIES: Record<string, string[]> = {
  'candidates:create': ['ADMINISTRADOR', 'ADMIN', 'RRHH', 'HR'],
  'processes:create': ['ADMINISTRADOR', 'ADMIN', 'RRHH', 'HR'],
  'exam-requests:create': ['ADMINISTRADOR', 'ADMIN', 'RRHH', 'HR'],
  'appointments:create': ['ADMINISTRADOR', 'ADMIN', 'RRHH', 'HR'],
  'medical-results:create': ['ADMINISTRADOR', 'ADMIN', 'MEDICO', 'DOCTOR'],
  'candidate-portal:read': ['CANDIDATO', 'CANDIDATE'],
};

@Injectable()
export class AccessControlService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  async getAccountOptions() {
    const [companies, clinics] = await Promise.all([
      this.prisma.empresa.findMany({
        where: { Activa: true },
        orderBy: { RazonSocial: 'asc' },
        select: { EmpresaId: true, RazonSocial: true },
      }),
      this.prisma.clinica.findMany({
        where: { Activa: true },
        orderBy: [{ Ciudad: 'asc' }, { Nombre: 'asc' }],
        select: { ClinicaId: true, Nombre: true, Ciudad: true },
      }),
    ]);
    return {
      companies: companies.map((company) => ({
        id: company.EmpresaId,
        name: company.RazonSocial,
      })),
      clinics: clinics.map((clinic) => ({
        id: clinic.ClinicaId,
        name: clinic.Nombre,
        city: clinic.Ciudad,
      })),
    };
  }

  async findManagedAccounts() {
    const accounts = await this.prisma.usuario.findMany({
      where: {
        UsuarioRol: {
          some: {
            Rol: { Codigo: { in: ['RRHH', 'HR', 'CLINICA', 'CLINIC'] } },
          },
        },
      },
      orderBy: [{ Apellidos: 'asc' }, { Nombres: 'asc' }],
      select: {
        UsuarioId: true,
        Nombres: true,
        Apellidos: true,
        Correo: true,
        Activo: true,
        Empresa: { select: { RazonSocial: true } },
        Clinica: { select: { Nombre: true } },
        UsuarioRol: {
          select: { Rol: { select: { Codigo: true, Nombre: true } } },
        },
      },
    });
    return accounts.map((account) => ({
      id: account.UsuarioId,
      name: `${account.Nombres} ${account.Apellidos}`.trim(),
      email: account.Correo,
      active: account.Activo,
      roles: account.UsuarioRol.map(({ Rol }) => Rol.Nombre),
      organization:
        account.Empresa?.RazonSocial ??
        account.Clinica?.Nombre ??
        'Sin asignar',
    }));
  }

  async createManagedAccount(input: CreateManagedAccountDto) {
    const email = input.correo.trim().toLowerCase();
    const existingUser = await this.prisma.usuario.findUnique({
      where: { Correo: email },
      select: { UsuarioId: true },
    });
    if (existingUser) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    let organizationId: number;
    let roleCode: string[];
    let data: { EmpresaId?: number; ClinicaId?: number };
    if (input.rol === 'HR') {
      if (!input.empresaId || input.clinicaId) {
        throw new BadRequestException(
          'Selecciona una empresa para la cuenta de RR. HH.',
        );
      }
      const company = await this.prisma.empresa.findFirst({
        where: { EmpresaId: input.empresaId, Activa: true },
        select: { EmpresaId: true },
      });
      if (!company)
        throw new NotFoundException('No se encontró una empresa activa.');
      organizationId = company.EmpresaId;
      roleCode = ['RRHH', 'HR'];
      data = { EmpresaId: organizationId };
    } else {
      if (!input.clinicaId || input.empresaId) {
        throw new BadRequestException(
          'Selecciona una clínica para la cuenta clínica.',
        );
      }
      const clinic = await this.prisma.clinica.findFirst({
        where: { ClinicaId: input.clinicaId, Activa: true },
        select: { ClinicaId: true },
      });
      if (!clinic)
        throw new NotFoundException('No se encontró una clínica activa.');
      organizationId = clinic.ClinicaId;
      roleCode = ['CLINICA', 'CLINIC'];
      data = { ClinicaId: organizationId };
    }

    const role = await this.prisma.rol.findFirst({
      where: { Codigo: { in: roleCode } },
      orderBy: { RolId: 'asc' },
      select: { RolId: true },
    });
    if (!role) {
      throw new InternalServerErrorException(
        'No está configurado el rol solicitado.',
      );
    }

    const passwordHash = await hash(randomBytes(32).toString('hex'), 12);
    try {
      await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.usuario.create({
          data: {
            ...data,
            Correo: email,
            HashContrasena: passwordHash,
            Nombres: input.nombres.trim(),
            Apellidos: input.apellidos.trim(),
          },
          select: { UsuarioId: true },
        });
        await transaction.usuarioRol.create({
          data: { UsuarioId: user.UsuarioId, RolId: role.RolId },
        });
      });
    } catch (error) {
      if (this.getPrismaCode(error) === 'P2002') {
        throw new ConflictException('Ya existe una cuenta con esos datos.');
      }
      throw error;
    }

    let activationEmailSent = true;
    try {
      await this.authService.requestPasswordRecovery(
        { email },
        { throwOnDeliveryFailure: true },
      );
    } catch {
      activationEmailSent = false;
    }
    return {
      message: 'La cuenta quedó creada.',
      activationEmailSent,
    };
  }

  async updateManagedAccountStatus(userId: number, active: boolean) {
    const account = await this.prisma.usuario.findFirst({
      where: {
        UsuarioId: userId,
        UsuarioRol: {
          some: {
            Rol: { Codigo: { in: ['RRHH', 'HR', 'CLINICA', 'CLINIC'] } },
          },
        },
      },
      select: { UsuarioId: true, Activo: true },
    });
    if (!account) {
      throw new NotFoundException('No se encontró la cuenta administrable.');
    }

    if (account.Activo !== active) {
      await this.prisma.usuario.update({
        where: { UsuarioId: account.UsuarioId },
        data: { Activo: active },
      });
    }

    return {
      userId: account.UsuarioId,
      active,
      message: active ? 'Cuenta activada.' : 'Cuenta desactivada.',
    };
  }

  private getPrismaCode(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('code' in error)) {
      return undefined;
    }
    return typeof error.code === 'string' ? error.code : undefined;
  }

  async getRoleMatrix() {
    const [roles, permissions] = await Promise.all([
      this.prisma.rol.findMany({
        orderBy: { RolId: 'asc' },
        select: {
          RolId: true,
          Codigo: true,
          Nombre: true,
          Descripcion: true,
          RolPermiso: { select: { Permiso: { select: { Codigo: true } } } },
        },
      }),
      this.prisma.permiso.findMany({
        orderBy: { Codigo: 'asc' },
        select: { Codigo: true, Nombre: true, Descripcion: true },
      }),
    ]);

    return {
      permissions,
      adminOnlyPermissions: ADMIN_ONLY_PERMISSIONS,
      rolePermissionPolicies: ROLE_PERMISSION_POLICIES,
      roles: roles.map((role) => ({
        id: role.RolId,
        code: role.Codigo,
        name: role.Nombre,
        description: role.Descripcion,
        permissions:
          role.Codigo === 'ADMINISTRADOR' || role.Codigo === 'ADMIN'
            ? permissions
                .map((permission) => permission.Codigo)
                .filter((code) => code !== 'candidate-portal:read')
            : role.RolPermiso.map(
                (assignment) => assignment.Permiso.Codigo,
              ).filter((code) => !ADMIN_ONLY_PERMISSIONS.includes(code)),
        locked: role.Codigo === 'ADMINISTRADOR' || role.Codigo === 'ADMIN',
      })),
    };
  }

  async updateRolePermissions(roleId: number, permissionCodes: string[]) {
    const role = await this.prisma.rol.findUnique({
      where: { RolId: roleId },
      select: { RolId: true, Codigo: true },
    });
    if (!role) throw new NotFoundException('No se encontró el rol.');
    if (role.Codigo === 'ADMINISTRADOR' || role.Codigo === 'ADMIN') {
      throw new BadRequestException(
        'Los permisos de Administración están protegidos.',
      );
    }
    if (permissionCodes.some((code) => ADMIN_ONLY_PERMISSIONS.includes(code))) {
      throw new BadRequestException(
        'Auditoría, permisos del sistema, clínicas y personal médico se reservan a Administración.',
      );
    }
    const disallowed = permissionCodes.filter((code) => {
      const allowedRoles = ROLE_PERMISSION_POLICIES[code];
      return allowedRoles && !allowedRoles.includes(role.Codigo);
    });
    if (disallowed.length) {
      throw new BadRequestException(
        `El rol ${role.Codigo} no puede recibir estos permisos: ${disallowed.join(', ')}.`,
      );
    }

    const permissions = await this.prisma.permiso.findMany({
      where: { Codigo: { in: permissionCodes } },
      select: { PermisoId: true, Codigo: true },
    });
    if (permissions.length !== permissionCodes.length) {
      throw new BadRequestException(
        'La matriz incluye permisos que no están configurados.',
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.rolPermiso.deleteMany({ where: { RolId: roleId } });
      for (const permission of permissions) {
        await transaction.rolPermiso.create({
          data: { RolId: roleId, PermisoId: permission.PermisoId },
        });
      }
    });

    return { roleId, permissions: permissions.map(({ Codigo }) => Codigo) };
  }
}

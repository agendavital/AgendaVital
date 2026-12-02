import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../database/prisma/prisma.service';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard', () => {
  const reflector = {
    getAllAndOverride: jest.fn<(key: string, targets: object[]) => string[]>(),
  };
  const prisma = {
    usuarioRol: {
      findMany: jest.fn<() => Promise<unknown[]>>(),
    },
  };

  let guard: PermissionsGuard;
  let context: ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new PermissionsGuard(
      reflector as unknown as Reflector,
      prisma as unknown as PrismaService,
    );
  });

  function setRequest(role: string) {
    context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { sub: 17, role } }),
      }),
    } as unknown as ExecutionContext;
  }

  it('permite al medico realizar una accion con permiso asignado', async () => {
    setRequest('DOCTOR');
    reflector.getAllAndOverride.mockReturnValue(['medical-results:create']);
    prisma.usuarioRol.findMany.mockResolvedValue([
      {
        Rol: {
          RolPermiso: [{ Permiso: { Codigo: 'medical-results:create' } }],
        },
      },
    ]);

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('rechaza una accion medica aunque se haya asignado a un rol no permitido', async () => {
    setRequest('HR');
    reflector.getAllAndOverride.mockReturnValue(['medical-results:create']);
    prisma.usuarioRol.findMany.mockResolvedValue([
      {
        Rol: {
          RolPermiso: [{ Permiso: { Codigo: 'medical-results:create' } }],
        },
      },
    ]);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('reserva los permisos de administracion incluso si el rol tiene una asignacion en la base', async () => {
    setRequest('HR');
    reflector.getAllAndOverride.mockReturnValue(['access-control:manage']);
    prisma.usuarioRol.findMany.mockResolvedValue([
      {
        Rol: {
          RolPermiso: [{ Permiso: { Codigo: 'access-control:manage' } }],
        },
      },
    ]);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

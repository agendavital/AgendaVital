import {
  ExecutionContext,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../database/prisma/prisma.service';
import { JwtAuthGuard } from './JwtAuthGuard';

const TEST_SECRET = 'test-secret-with-at-least-32-characters';

type TestPayload = {
  sub: number;
  role: string;
  iat: number;
  exp: number;
};

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function createToken(
  options: {
    payload?: TestPayload;
    secret?: string;
    algorithm?: string;
  } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: options.algorithm ?? 'HS256', typ: 'JWT' });
  const payload = encode(
    options.payload ?? {
      sub: 42,
      role: 'ADMIN',
      iat: now,
      exp: now + 3600,
    },
  );
  const signature = createHmac('sha256', options.secret ?? TEST_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

function createContext(accessToken?: string) {
  const request: {
    method: string;
    headers: { cookie?: string };
    user?: TestPayload;
  } = { method: 'GET', headers: {} };

  if (accessToken) {
    request.headers.cookie = `agenda_vital_session=${accessToken}`;
  }

  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;

  return { context, request };
}

describe('JwtAuthGuard', () => {
  const originalSecret = process.env.JWT_SECRET;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    guard = new JwtAuthGuard({
      usuario: {
        findUnique: () => Promise.resolve({ Activo: true }),
      },
    } as unknown as PrismaService);
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('acepta un token valido y adjunta sus claims a la solicitud', async () => {
    const token = createToken();
    const { context, request } = createContext(token);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toMatchObject({ sub: 42, role: 'ADMIN' });
  });

  it('rechaza un token cuando la cuenta ya fue desactivada', async () => {
    const inactiveGuard = new JwtAuthGuard({
      usuario: {
        findUnique: () => Promise.resolve({ Activo: false }),
      },
    } as unknown as PrismaService);
    const { context } = createContext(createToken());

    await expect(inactiveGuard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza una solicitud sin token', async () => {
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza un token con formato invalido', async () => {
    const { context } = createContext('no-es-un-jwt');

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza una firma incorrecta', async () => {
    const token = createToken({ secret: 'a-different-secret' });
    const { context } = createContext(token);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza un token expirado', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = createToken({
      payload: { sub: 42, role: 'ADMIN', iat: now - 120, exp: now - 60 },
    });
    const { context } = createContext(token);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza algoritmos distintos de HS256', async () => {
    const token = createToken({ algorithm: 'none' });
    const { context } = createContext(token);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza roles que el backend no reconoce', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = createToken({
      payload: { sub: 42, role: 'UNKNOWN', iat: now, exp: now + 3600 },
    });
    const { context } = createContext(token);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('falla con error de servidor si falta JWT_SECRET', async () => {
    delete process.env.JWT_SECRET;
    const token = createToken();
    const { context } = createContext(token);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});

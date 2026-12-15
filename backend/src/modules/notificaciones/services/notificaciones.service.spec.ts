import type { PrismaService } from '../../../database/prisma/prisma.service';
import { NotificacionesService } from './notificaciones.service';

describe('Trabajador de recordatorios de cita', () => {
  const originalEnv = process.env;
  const reminder = {
    NotificacionId: 8n,
    Estado: 'PENDIENTE',
    Usuario: { Correo: 'candidate@example.test' },
    Cita: {
      EstadoCita: { Codigo: 'PROGRAMADA' },
      Disponibilidad: { InicioEn: new Date('2026-12-20T19:00:00Z') },
    },
    IntentoNotificacion: [],
  };

  function startWorker(overrides = {}) {
    const prisma = {
      notificacion: {
        findMany: jest.fn().mockResolvedValue([{ ...reminder, ...overrides }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      intentoNotificacion: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const service = new NotificacionesService(
      prisma as unknown as PrismaService,
    );
    service.onModuleInit();
    return { prisma, service };
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-19T19:00:00Z') });
    process.env = {
      ...originalEnv,
      ENABLE_APPOINTMENT_EMAIL_REMINDERS: 'true',
      FRONTEND_URL: 'https://portal.example.test',
      RESEND_API_KEY: 'test-key',
      RESEND_FROM: 'reminders@example.test',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('no consulta ni envía recordatorios si el trabajador está desactivado', async () => {
    process.env.ENABLE_APPOINTMENT_EMAIL_REMINDERS = 'false';
    const fetchMock = jest.spyOn(global, 'fetch');
    const { prisma, service } = startWorker();
    await jest.advanceTimersByTimeAsync(120_000);
    expect(prisma.notificacion.findMany).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });

  it('registra la aceptación de Resend sin depender de SMTP', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(Response.json({ id: 'resend-id' }));
    const { prisma, service } = startWorker();
    await jest.advanceTimersByTimeAsync(0);
    expect(prisma.intentoNotificacion.create).toHaveBeenCalledWith({
      data: {
        NotificacionId: 8n,
        NumeroIntento: 1,
        Estado: 'ENVIADO',
        ReferenciaProveedor: 'resend-id',
      },
    });
    expect(prisma.notificacion.update).toHaveBeenCalledWith({
      where: { NotificacionId: 8n },
      data: { Estado: 'ENVIADA' },
    });
    service.onModuleDestroy();
  });

  it('reprograma el recordatorio si la API rechaza el envío', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 503 }));
    const { prisma, service } = startWorker();
    await jest.advanceTimersByTimeAsync(0);
    expect(prisma.notificacion.update).toHaveBeenCalledWith({
      where: { NotificacionId: 8n },
      data: {
        Estado: 'PENDIENTE',
        ProgramadaEn: new Date('2026-12-19T19:05:00Z'),
      },
    });
    service.onModuleDestroy();
  });

  it('no envía recordatorios de citas canceladas', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    const { prisma, service } = startWorker({
      Cita: { ...reminder.Cita, EstadoCita: { Codigo: 'CANCELADA' } },
    });
    await jest.advanceTimersByTimeAsync(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.notificacion.updateMany).toHaveBeenCalledWith({
      where: { NotificacionId: 8n, Estado: 'PENDIENTE' },
      data: { Estado: 'CANCELADA' },
    });
    service.onModuleDestroy();
  });
});

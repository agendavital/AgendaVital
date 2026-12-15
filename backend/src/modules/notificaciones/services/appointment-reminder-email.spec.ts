import { sendAppointmentReminder } from './appointment-reminder-email';

describe('Recordatorio de cita por Resend', () => {
  const config = {
    apiKey: 'fake-api-key',
    from: 'AgendaVital <test@example.com>',
    portalUrl: 'https://portal.example.com',
  };
  const reminder = { notificationId: 42n, to: 'candidate@example.test' };

  afterEach(() => jest.restoreAllMocks());

  it('envía el enlace del portal sin datos clínicos y conserva la clave al reintentar', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => Response.json({ id: 'provider-id' }));

    await expect(sendAppointmentReminder(config, reminder)).resolves.toBe(
      'provider-id',
    );
    await sendAppointmentReminder(config, reminder);
    for (const [url, request] of fetchMock.mock.calls) {
      expect(url).toBe('https://api.resend.com/emails');
      expect(request).toMatchObject({
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: 'Bearer fake-api-key',
          'Content-Type': 'application/json',
          'Idempotency-Key': 'agendavital/appointment-reminder/42',
        },
      });
      expect(JSON.parse(request!.body as string)).toEqual({
        from: config.from,
        to: [reminder.to],
        subject: 'AgendaVital | Tienes un recordatorio',
        text: expect.stringContaining(config.portalUrl),
      });
    }
  });

  it('no usa el cuerpo de un error del proveedor como detalle del intento', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response('candidate@example.test', { status: 429 }),
      );
    await expect(sendAppointmentReminder(config, reminder)).rejects.toThrow(
      'Resend rechazó el recordatorio (HTTP 429).',
    );
  });

  it('no declara éxito sin identificador de Resend', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ id: '' }));
    await expect(sendAppointmentReminder(config, reminder)).rejects.toThrow(
      'Resend no devolvió un identificador de mensaje válido.',
    );
  });

  it('propaga un error de red para que el trabajador reintente', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new TypeError('fetch failed'));
    await expect(sendAppointmentReminder(config, reminder)).rejects.toThrow(
      'fetch failed',
    );
  });
});

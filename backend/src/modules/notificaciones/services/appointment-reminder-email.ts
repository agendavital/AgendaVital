type ReminderEmailConfig = {
  apiKey: string;
  from: string;
  portalUrl: string;
};

export async function sendAppointmentReminder(
  config: ReminderEmailConfig,
  reminder: { notificationId: bigint; to: string },
): Promise<string> {
  // Keep the same key across retries and concurrent workers. Resend remembers it
  // for 24 hours; the database still records the final outcome.
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `agendavital/appointment-reminder/${reminder.notificationId}`,
    },
    body: JSON.stringify({
      from: config.from,
      to: [reminder.to],
      subject: 'AgendaVital | Tienes un recordatorio',
      text: `Tienes un recordatorio en AgendaVital. Ingresa a tu cuenta para consultar los detalles: ${config.portalUrl}`,
    }),
  });

  if (!response.ok) {
    // Never include the provider body, which can contain recipient data.
    await response.body?.cancel();
    throw new Error(
      `Resend rechazó el recordatorio (HTTP ${response.status}).`,
    );
  }

  const result: unknown = await response.json().catch(() => null);
  if (
    !result ||
    typeof result !== 'object' ||
    !('id' in result) ||
    typeof result.id !== 'string' ||
    !result.id.trim()
  ) {
    throw new Error('Resend no devolvió un identificador de mensaje válido.');
  }
  return result.id;
}

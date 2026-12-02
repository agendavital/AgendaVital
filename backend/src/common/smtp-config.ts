export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  configured: boolean;
}

function readValue(standardName: string, legacyName: string): string {
  return (
    process.env[standardName]?.trim() || process.env[legacyName]?.trim() || ''
  );
}

export function getSmtpConfig(): SmtpConfig {
  const host = readValue('SMTP_HOST', 'SMIP_HOST');
  const rawPort = readValue('SMTP_PORT', 'SMIP_PORT') || '587';
  const port = Number(rawPort);
  const user = readValue('SMTP_USER', 'SMIP_USER');
  const pass = readValue('SMTP_PASS', 'SMIP_PASS');
  const from = readValue('SMTP_FROM', 'SMIP_FROM');
  const secureValue = readValue('SMTP_SECURE', 'SMIP_SECURE');

  return {
    host,
    port,
    secure: secureValue.toLowerCase() === 'true',
    user,
    pass,
    from,
    configured: Boolean(
      host &&
      Number.isInteger(port) &&
      port > 0 &&
      port <= 65535 &&
      user &&
      pass &&
      from,
    ),
  };
}

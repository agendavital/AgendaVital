import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { getSmtpConfig } from './smtp-config';

const variables = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM',
  'SMTP_SECURE',
  'SMIP_HOST',
  'SMIP_PORT',
  'SMIP_USER',
  'SMIP_PASS',
  'SMIP_FROM',
  'SMIP_SECURE',
] as const;

const originalValues = new Map<string, string | undefined>();

describe('getSmtpConfig', () => {
  beforeEach(() => {
    for (const name of variables) {
      originalValues.set(name, process.env[name]);
      delete process.env[name];
    }
  });

  afterEach(() => {
    for (const name of variables) {
      const originalValue = originalValues.get(name);
      if (originalValue === undefined) delete process.env[name];
      else process.env[name] = originalValue;
    }
    originalValues.clear();
  });

  it('lee las variables SMTP estándar', () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'user@example.com';
    process.env.SMTP_PASS = 'secret';
    process.env.SMTP_FROM = 'AgendaVital <noreply@example.com>';
    process.env.SMTP_SECURE = 'true';

    expect(getSmtpConfig()).toEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'user@example.com',
      pass: 'secret',
      from: 'AgendaVital <noreply@example.com>',
      configured: true,
    });
  });

  it('mantiene compatibilidad con las variables SMIP antiguas', () => {
    process.env.SMIP_HOST = 'smtp.legacy.example.com';
    process.env.SMIP_PORT = '465';
    process.env.SMIP_USER = 'legacy@example.com';
    process.env.SMIP_PASS = 'legacy-secret';
    process.env.SMIP_FROM = 'AgendaVital <legacy@example.com>';
    process.env.SMIP_SECURE = 'true';

    expect(getSmtpConfig()).toMatchObject({
      host: 'smtp.legacy.example.com',
      port: 465,
      secure: true,
      user: 'legacy@example.com',
      pass: 'legacy-secret',
      configured: true,
    });
  });

  it('prefiere SMTP estándar y detecta una configuración incompleta', () => {
    process.env.SMTP_HOST = 'smtp.standard.example.com';
    process.env.SMIP_HOST = 'smtp.legacy.example.com';
    process.env.SMTP_PORT = '70000';

    expect(getSmtpConfig()).toMatchObject({
      host: 'smtp.standard.example.com',
      port: 70000,
      configured: false,
    });
  });
});

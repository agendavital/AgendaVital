export interface ResendConfig {
  apiKey: string;
  from: string;
  configured: boolean;
}

export function getResendConfig(): ResendConfig {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const from = process.env.RESEND_FROM?.trim() ?? '';

  return {
    apiKey,
    from,
    configured: Boolean(apiKey && from),
  };
}

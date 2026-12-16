import { WhatsAppCloudProvider } from './providers/whatsapp-cloud';
import { DemoProvider } from './providers/demo';
import type { MessagingProvider } from './types';

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export function getProvider(): MessagingProvider {
  if (whatsappConfigured()) {
    return new WhatsAppCloudProvider(process.env.WHATSAPP_TOKEN!, process.env.WHATSAPP_PHONE_NUMBER_ID!);
  }
  return new DemoProvider();
}

export function publicBaseUrl(req?: Request) {
  const env = process.env.APP_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (env) return env.replace(/\/$/, '');
  if (req) {
    const u = new URL(req.url);
    return `${u.protocol}//${u.host}`;
  }
  return 'http://localhost:3010';
}

export * from './types';

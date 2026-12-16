import type { BotMessage, MessagingProvider } from '../types';

/** No-op sender used when WhatsApp isn't configured; the webhook route still logs every reply. */
export class DemoProvider implements MessagingProvider {
  readonly id = 'demo' as const;
  async send(_to: string, _message: BotMessage) {
    return { ok: true, id: `demo-${Date.now()}` };
  }
}

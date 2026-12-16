import type { BotMessage, MessagingProvider } from '../types';

/**
 * WhatsApp Business Cloud API (Meta Graph) sender.
 * Env: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, optional WHATSAPP_GRAPH_VERSION.
 * Media links must be public HTTPS URLs (set APP_PUBLIC_URL).
 * Messages outside the 24h customer-service window (e.g. proactive dashcam
 * alerts) must use an approved template — see docs/whatsapp-bot.md.
 */
export class WhatsAppCloudProvider implements MessagingProvider {
  readonly id = 'whatsapp-cloud' as const;

  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
    private readonly version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0',
  ) {}

  async send(to: string, message: BotMessage) {
    return this.post({ messaging_product: 'whatsapp', recipient_type: 'individual', to: to.replace(/\D/g, ''), ...toPayload(message) });
  }

  /**
   * One-time code via an approved AUTHENTICATION template (copy-code button).
   * Template name: WHATSAPP_OTP_TEMPLATE (default "4ds_otp"), language WHATSAPP_OTP_LANG (default "en").
   */
  async sendOtp(to: string, code: string) {
    return this.post({
      messaging_product: 'whatsapp',
      to: to.replace(/\D/g, ''),
      type: 'template',
      template: {
        name: process.env.WHATSAPP_OTP_TEMPLATE || '4ds_otp',
        language: { code: process.env.WHATSAPP_OTP_LANG || 'en' },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: code }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
        ],
      },
    });
  }

  private async post(body: Record<string, unknown>) {
    try {
      const res = await fetch(`https://graph.facebook.com/${this.version}/${this.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
      if (!res.ok) return { ok: false, error: json.error?.message ?? `HTTP ${res.status}` };
      return { ok: true, id: json.messages?.[0]?.id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'send failed' };
    }
  }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function toPayload(m: BotMessage): Record<string, unknown> {
  switch (m.kind) {
    case 'text':
      return { type: 'text', text: { preview_url: Boolean(m.link), body: m.link ? `${m.text}\n${m.link.url}` : m.text } };
    case 'buttons':
      return {
        type: 'interactive',
        interactive: {
          type: 'button',
          ...(m.header ? { header: { type: 'text', text: clip(m.header, 60) } } : {}),
          body: { text: clip(m.text, 1024) },
          action: { buttons: m.buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: clip(b.title, 20) } })) },
        },
      };
    case 'list':
      return {
        type: 'interactive',
        interactive: {
          type: 'list',
          ...(m.header ? { header: { type: 'text', text: clip(m.header, 60) } } : {}),
          body: { text: clip(m.text, 1024) },
          action: {
            button: clip(m.button, 20),
            sections: [
              {
                title: 'Options',
                rows: m.rows.slice(0, 10).map((r) => ({
                  id: r.id,
                  title: clip(r.title, 24),
                  ...(r.description ? { description: clip(r.description, 72) } : {}),
                })),
              },
            ],
          },
        },
      };
    case 'image':
      return { type: 'image', image: { link: m.url, caption: m.caption } };
    case 'video':
      return { type: 'video', video: { link: m.url, caption: m.caption } };
    case 'document':
      return { type: 'document', document: { link: m.url, filename: m.filename, caption: m.caption } };
    case 'location':
      return { type: 'location', location: { latitude: m.lat, longitude: m.lng, name: m.name, address: m.address } };
  }
}

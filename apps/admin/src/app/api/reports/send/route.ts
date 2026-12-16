import { appendLog } from '@/lib/messaging/store';
import { getProvider, publicBaseUrl, whatsappConfigured } from '@/lib/messaging';

export const dynamic = 'force-dynamic';

/**
 * Deliver a generated report to email or WhatsApp.
 * WhatsApp: real send through the Cloud API when WHATSAPP_* env is set, otherwise
 * it lands in the demo WhatsApp log (visible in Control room → WhatsApp bot).
 * Email: queued for the mail service (REPORT_EMAIL_FALLBACK / SMTP to wire);
 * in demo it is recorded and acknowledged.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { channel?: string; to?: string; path?: string; filename?: string; title?: string };
  const channel = body.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const path = typeof body.path === 'string' && body.path.startsWith('/api/reports/') ? body.path : null;
  if (!path) return Response.json({ ok: false, error: 'Unknown report' }, { status: 400 });
  const url = `${publicBaseUrl(req)}${path}`;
  const filename = (body.filename || 'report.pdf').replace(/[^\w.\- ]/g, '');
  const to = (body.to || '').trim() || (channel === 'whatsapp' ? '+27820000000' : process.env.REPORT_EMAIL_FALLBACK || 'ops@4ds-security.co.za');

  if (channel === 'whatsapp') {
    const msg = { kind: 'document' as const, url, filename, caption: body.title || 'Your 4DS report' };
    const live = whatsappConfigured();
    const res = live ? await getProvider().send(to, msg) : { ok: true };
    appendLog({ phone: to, direction: 'out', message: msg, status: res.ok ? 'sent' : 'failed', error: res.ok ? undefined : (res as { error?: string }).error });
    return Response.json({ ok: res.ok, mode: live ? 'live' : 'demo', to });
  }
  return Response.json({ ok: true, mode: 'demo', to, url });
}

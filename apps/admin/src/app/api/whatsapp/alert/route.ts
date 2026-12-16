import { NextResponse } from 'next/server';
import { buildDashcamAlert } from '@/lib/messaging/bot';
import { getProvider } from '@/lib/messaging';
import { appendLog, getSession, saveSession } from '@/lib/messaging/store';
import type { DashcamEventType } from '@/lib/nexus-demo/fleet';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Platform → WhatsApp proactive alert (AI dashcam event, panic, alarm).
 * Called by the API/event pipeline with header `x-alert-key: $WHATSAPP_ALERT_KEY`.
 */
export async function POST(req: Request) {
  const key = process.env.WHATSAPP_ALERT_KEY;
  if (!key || req.headers.get('x-alert-key') !== key) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const { phone, vehicleId, type } = (await req.json().catch(() => ({}))) as {
    phone?: string;
    vehicleId?: string;
    type?: DashcamEventType;
  };
  if (!phone || !vehicleId) return NextResponse.json({ ok: false, error: 'phone and vehicleId required' }, { status: 400 });
  const alertId = `al-${Date.now().toString(36)}`;
  const msg = buildDashcamAlert(vehicleId, type ?? 'forward-collision', new Date(), alertId);
  const s = getSession(phone);
  saveSession({ ...s, pendingAlertId: alertId });
  const res = await getProvider().send(phone, msg);
  appendLog({ direction: 'out', phone, message: msg, status: res.ok ? 'sent' : 'failed', error: res.error });
  return NextResponse.json({ ok: res.ok, alertId, error: res.error });
}

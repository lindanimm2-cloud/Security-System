import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { handleInbound } from '@/lib/messaging/bot';
import { getProvider, publicBaseUrl } from '@/lib/messaging';
import { appendLog, getSession, saveSession } from '@/lib/messaging/store';
import type { InboundMessage } from '@/lib/messaging/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Meta webhook verification handshake. */
export function GET(req: Request) {
  const u = new URL(req.url);
  const mode = u.searchParams.get('hub.mode');
  const token = u.searchParams.get('hub.verify_token');
  const challenge = u.searchParams.get('hub.challenge') ?? '';
  if (mode === 'subscribe' && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

type WaWebhook = {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: {
          from: string;
          type: string;
          text?: { body: string };
          interactive?: { button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } };
          button?: { payload?: string; text?: string };
          location?: { latitude: number; longitude: number };
        }[];
      };
    }[];
  }[];
};

function validSignature(raw: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // signature check disabled until the app secret is set
  if (!header?.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get('x-hub-signature-256'))) {
    return new NextResponse('Invalid signature', { status: 401 });
  }
  let body: WaWebhook;
  try {
    body = JSON.parse(raw) as WaWebhook;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const provider = getProvider();
  const baseUrl = publicBaseUrl(req);
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      for (const m of value?.messages ?? []) {
        const name = value?.contacts?.find((c) => c.wa_id === m.from)?.profile?.name;
        const inbound: InboundMessage = {
          from: m.from,
          text: m.text?.body ?? m.button?.text,
          replyId: m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? m.button?.payload,
          replyTitle: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title,
          location: m.location ? { lat: m.location.latitude, lng: m.location.longitude } : undefined,
        };
        appendLog({ direction: 'in', phone: m.from, message: { kind: 'text', text: inbound.text ?? inbound.replyTitle ?? `[${m.type}]` } });
        const { session, replies } = handleInbound(getSession(m.from, name?.split(' ')[0]), inbound, {
          baseUrl,
          now: new Date(),
          email: process.env.REPORT_EMAIL_FALLBACK,
          // Live: never echo the code in chat — deliver it with the auth template.
          revealOtp: provider.id === 'demo',
          onOtp: (phone, code) => {
            void provider.sendOtp?.(phone, code);
          },
          onEmergency: (e) => {
            appendLog({ direction: 'in', phone: e.phone, message: { kind: 'text', text: `[SOS ${e.type.toUpperCase()}]` }, status: 'sent' });
            void forwardEmergency(e);
          },
        });
        saveSession(session);
        for (const reply of replies) {
          const res = await provider.send(m.from, reply);
          appendLog({ direction: 'out', phone: m.from, message: reply, status: res.ok ? 'sent' : 'failed', error: res.error });
        }
      }
    }
  }
  // Meta expects a fast 200 for every delivery.
  return NextResponse.json({ ok: true });
}

/**
 * Hand a WhatsApp SOS to the platform's panic pipeline.
 * Set EMERGENCY_FORWARD_URL to an internal endpoint that maps the phone number to a
 * client and creates the panic/medical/fire incident (same as /client/panic).
 */
async function forwardEmergency(e: { phone: string; type: string; location?: { lat: number; lng: number } }) {
  const url = process.env.EMERGENCY_FORWARD_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-alert-key': process.env.WHATSAPP_ALERT_KEY ?? '' },
      body: JSON.stringify({ source: 'whatsapp', ...e }),
    });
  } catch {
    /* logged by the caller; WhatsApp still got a reply */
  }
}

import { NextResponse } from 'next/server';
import { handleInbound } from '@/lib/messaging/bot';
import { getProvider, publicBaseUrl } from '@/lib/messaging';
import { appendLog, findSessionByToken, saveSession } from '@/lib/messaging/store';
import { DEMO_VEHICLES, haversineKm } from '@/lib/nexus-demo/fleet';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Driver "I'm at the vehicle" page posts here with the phone's GPS fix. */
export async function POST(req: Request) {
  const { token, vehicleId, lat, lng } = (await req.json().catch(() => ({}))) as {
    token?: string;
    vehicleId?: string;
    lat?: number;
    lng?: number;
  };
  if (!token || typeof lat !== 'number' || typeof lng !== 'number') {
    return NextResponse.json({ ok: false, error: 'Missing token or location' }, { status: 400 });
  }
  const v = DEMO_VEHICLES.find((x) => x.id === vehicleId);
  const distanceM = v ? Math.round(haversineKm(v, { lat, lng }) * 1000) : null;
  const maxM = Number(process.env.DRIVER_CONFIRM_RADIUS_M || 0);
  if (maxM > 0 && distanceM != null && distanceM > maxM) {
    return NextResponse.json({ ok: false, distanceM, error: `You're ${distanceM} m from the vehicle.` }, { status: 409 });
  }

  // Live WhatsApp session (webhook flow). The simulator handles its own session client-side.
  const session = findSessionByToken(token);
  if (session) {
    const { session: next, replies } = handleInbound(
      session,
      { from: session.phone, replyId: 'confirm-at-vehicle', location: { lat, lng } },
      { baseUrl: publicBaseUrl(req), now: new Date() },
    );
    saveSession(next);
    const provider = getProvider();
    for (const reply of replies) {
      const res = await provider.send(session.phone, reply);
      appendLog({ direction: 'out', phone: session.phone, message: reply, status: res.ok ? 'sent' : 'failed', error: res.error });
    }
  }
  return NextResponse.json({ ok: true, distanceM, live: Boolean(session) });
}

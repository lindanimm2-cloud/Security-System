import { NextResponse } from 'next/server';

/**
 * Minimal in-memory signalling relay for live (non-demo) in-app voice calls.
 * Polled by the clients. Single-process only: on multi-instance hosting this needs a
 * shared store (Redis etc.). Demo mode uses a browser-local relay instead.
 */
type Rec = {
  id: string;
  status: 'RINGING' | 'CONNECTED' | 'ENDED' | 'DECLINED' | 'MISSED';
  callerName: string;
  callerAccount: string;
  incidentId: string | null;
  incidentRef: string | null;
  demo: boolean;
  createdAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  endedBy: string | null;
  signals: { id: string; from: string; kind: string; data: unknown }[];
};

const g = globalThis as unknown as { __voiceCalls?: Map<string, Rec>; __voiceTimeline?: Record<string, unknown[]> };
const calls = (g.__voiceCalls ??= new Map());
const timeline = (g.__voiceTimeline ??= {});

function prune() {
  const now = Date.now();
  for (const [k, c] of calls) if (now - c.createdAt > 10 * 60_000) calls.delete(k);
}

export async function GET(req: Request) {
  prune();
  const incidentId = new URL(req.url).searchParams.get('incidentTimeline');
  if (incidentId) return NextResponse.json({ timeline: timeline[incidentId] ?? [] });
  return NextResponse.json({ calls: [...calls.values()].sort((a, b) => a.createdAt - b.createdAt) });
}

export async function POST(req: Request) {
  prune();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const op = String(body.op ?? '');
  if (op === 'timeline') {
    const id = String(body.incidentId ?? '');
    if (id) (timeline[id] ??= []).push({ id: `vc-${Date.now()}`, text: String(body.text ?? ''), createdAt: new Date().toISOString() });
    return NextResponse.json({ call: null });
  }
  if (op === 'create') {
    const c = (body.call ?? {}) as Partial<Rec>;
    if (!c.id) return NextResponse.json({ error: 'missing id' }, { status: 400 });
    const rec: Rec = {
      id: String(c.id),
      status: 'RINGING',
      callerName: String(c.callerName ?? 'Client').slice(0, 80),
      callerAccount: String(c.callerAccount ?? '').slice(0, 80),
      incidentId: c.incidentId ? String(c.incidentId) : null,
      incidentRef: c.incidentRef ? String(c.incidentRef) : null,
      demo: false,
      createdAt: Date.now(),
      answeredAt: null,
      endedAt: null,
      endedBy: null,
      signals: [],
    };
    calls.set(rec.id, rec);
    return NextResponse.json({ call: rec });
  }
  const c = calls.get(String(body.id ?? ''));
  if (!c) return NextResponse.json({ call: null });
  const open = c.status === 'RINGING' || c.status === 'CONNECTED';
  if (op === 'signal' && open) {
    const s = body.signal as { from: string; kind: string; data: unknown };
    if (s && ['client', 'control'].includes(s.from) && ['offer', 'answer', 'ice'].includes(s.kind)) {
      c.signals.push({ id: c.id, from: s.from, kind: s.kind, data: s.data });
    }
  } else if (op === 'answer' && c.status === 'RINGING') {
    c.status = 'CONNECTED';
    c.answeredAt = Date.now();
  } else if (op === 'decline' && c.status === 'RINGING') {
    c.status = 'DECLINED';
    c.endedAt = Date.now();
    c.endedBy = 'control';
  } else if (op === 'end' && open) {
    c.status = 'ENDED';
    c.endedAt = Date.now();
    c.endedBy = body.by === 'control' ? 'control' : 'client';
  } else if (op === 'missed' && c.status === 'RINGING') {
    c.status = 'MISSED';
    c.endedAt = Date.now();
    c.endedBy = 'timeout';
  }
  return NextResponse.json({ call: c });
}

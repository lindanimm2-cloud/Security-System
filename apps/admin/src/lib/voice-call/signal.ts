'use client';

import { isDemoMode } from '@/lib/demo/is-demo-mode';

/**
 * Signalling for in-app client → control room voice calls.
 *
 * The app has no server of its own for WebRTC signalling: /calls is served by the external
 * API (or the in-browser demo handler), and Socket.IO is disabled in demo mode. So:
 *  - demo mode: a localStorage-backed relay shared by every tab/window of this browser
 *    (storage events), which lets a client tab and a control-room tab talk to each other.
 *  - live mode: minimal Next.js API routes (/api/voice-call/*) polled every ~1s.
 * Only SDP/ICE and call state travel here; audio itself is peer-to-peer WebRTC.
 */

export type VoiceStatus = 'RINGING' | 'CONNECTED' | 'ENDED' | 'DECLINED' | 'MISSED';

export type VoiceSignal = {
  id: string;
  from: 'client' | 'control';
  kind: 'offer' | 'answer' | 'ice';
  data: unknown;
};

export type VoiceCallRecord = {
  id: string;
  status: VoiceStatus;
  callerName: string;
  callerAccount: string;
  incidentId: string | null;
  incidentRef: string | null;
  demo: boolean;
  createdAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  endedBy: 'client' | 'control' | 'timeout' | null;
  signals: VoiceSignal[];
};

export type VoiceOp =
  | { op: 'create'; call: Pick<VoiceCallRecord, 'id' | 'callerName' | 'callerAccount' | 'incidentId' | 'incidentRef' | 'demo'> }
  | { op: 'signal'; id: string; signal: Omit<VoiceSignal, 'id'> }
  | { op: 'answer'; id: string }
  | { op: 'decline'; id: string }
  | { op: 'end'; id: string; by: 'client' | 'control' }
  | { op: 'missed'; id: string }
  | { op: 'timeline'; incidentId: string; text: string };

const KEY = '4ds-voice-calls-v1';
const TL_KEY = '4ds-voice-call-timeline-v1';
export const VOICE_EVENT = '4ds-voice-call-change';
const KEEP_MS = 10 * 60_000;

type Store = Record<string, VoiceCallRecord>;

function readStore(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

function writeStore(s: Store) {
  const now = Date.now();
  for (const k of Object.keys(s)) if (now - s[k].createdAt > KEEP_MS) delete s[k];
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(VOICE_EVENT));
}

export function readDemoTimeline(incidentId: string): { id: string; text: string; createdAt: string }[] {
  try {
    const all = JSON.parse(localStorage.getItem(TL_KEY) ?? '{}') as Record<string, { id: string; text: string; createdAt: string }[]>;
    return all[incidentId] ?? [];
  } catch {
    return [];
  }
}

function localApply(body: VoiceOp): VoiceCallRecord | null {
  const s = readStore();
  if (body.op === 'timeline') {
    try {
      const all = JSON.parse(localStorage.getItem(TL_KEY) ?? '{}') as Record<string, { id: string; text: string; createdAt: string }[]>;
      (all[body.incidentId] ??= []).push({ id: `vc-${Date.now()}`, text: body.text, createdAt: new Date().toISOString() });
      localStorage.setItem(TL_KEY, JSON.stringify(all));
    } catch {
      /* ignore */
    }
    return null;
  }
  if (body.op === 'create') {
    // one active call at a time from this client: close older ringing/connected ones from the same browser store
    const call: VoiceCallRecord = {
      ...body.call,
      status: 'RINGING',
      createdAt: Date.now(),
      answeredAt: null,
      endedAt: null,
      endedBy: null,
      signals: [],
    };
    s[call.id] = call;
    writeStore(s);
    return call;
  }
  const c = s[body.id];
  if (!c) return null;
  const open = c.status === 'RINGING' || c.status === 'CONNECTED';
  if (body.op === 'signal') {
    if (open) c.signals.push({ ...body.signal, id: c.id });
  } else if (body.op === 'answer') {
    if (c.status === 'RINGING') {
      c.status = 'CONNECTED';
      c.answeredAt = Date.now();
    }
  } else if (body.op === 'decline') {
    if (c.status === 'RINGING') {
      c.status = 'DECLINED';
      c.endedAt = Date.now();
      c.endedBy = 'control';
    }
  } else if (body.op === 'end') {
    if (open) {
      c.status = 'ENDED';
      c.endedAt = Date.now();
      c.endedBy = body.by;
    }
  } else if (body.op === 'missed') {
    if (c.status === 'RINGING') {
      c.status = 'MISSED';
      c.endedAt = Date.now();
      c.endedBy = 'timeout';
    }
  }
  writeStore(s);
  return c;
}

function localList(): VoiceCallRecord[] {
  const s = readStore();
  return Object.values(s).sort((a, b) => a.createdAt - b.createdAt);
}

const useLocal = () => isDemoMode() || typeof window === 'undefined';

export async function voiceOp(body: VoiceOp): Promise<VoiceCallRecord | null> {
  if (useLocal()) return localApply(body);
  const res = await fetch('/api/voice-call', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Call signalling unavailable');
  const json = (await res.json()) as { call: VoiceCallRecord | null };
  return json.call;
}

export async function voiceList(): Promise<VoiceCallRecord[]> {
  if (useLocal()) return localList();
  const res = await fetch('/api/voice-call', { cache: 'no-store' });
  if (!res.ok) return [];
  const json = (await res.json()) as { calls: VoiceCallRecord[] };
  return json.calls ?? [];
}

export async function voiceGet(id: string): Promise<VoiceCallRecord | null> {
  return (await voiceList()).find((c) => c.id === id) ?? null;
}

/** Subscribe to changes (local relay events; live mode relies on polling by the caller). */
export function onVoiceChange(fn: () => void) {
  const storage = (e: StorageEvent) => {
    if (!e.key || e.key === KEY) fn();
  };
  window.addEventListener(VOICE_EVENT, fn);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener(VOICE_EVENT, fn);
    window.removeEventListener('storage', storage);
  };
}

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const turn = process.env.NEXT_PUBLIC_TURN_URL;
  if (turn) {
    servers.push({
      urls: turn.split(',').map((u) => u.trim()).filter(Boolean),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
}

export function fmtClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Short generated ring tone (no audio files). Returns a stop function. */
export function startRingtone(): () => void {
  let ctx: AudioContext | null = null;
  let timer: number | null = null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return () => undefined;
    ctx = new AC();
    const ring = () => {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      for (const [start, dur] of [[0, 0.4], [0.6, 0.4]] as const) {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0 + start);
        g.gain.exponentialRampToValueAtTime(0.18, t0 + start + 0.03);
        g.gain.setValueAtTime(0.18, t0 + start + dur - 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
        g.connect(ctx.destination);
        for (const f of [440, 480]) {
          const o = ctx.createOscillator();
          o.frequency.value = f;
          o.connect(g);
          o.start(t0 + start);
          o.stop(t0 + start + dur);
        }
      }
    };
    void ctx.resume().catch(() => undefined);
    ring();
    timer = window.setInterval(ring, 3000);
  } catch {
    /* autoplay blocked */
  }
  return () => {
    if (timer) window.clearInterval(timer);
    void ctx?.close().catch(() => undefined);
    ctx = null;
  };
}

export const VOICE_START_EVENT = '4ds-voice-call-start';
export function startControlRoomVoiceCall(opts: { incidentId?: string | null; incidentRef?: string | null } = {}) {
  window.dispatchEvent(new CustomEvent(VOICE_START_EVENT, { detail: opts }));
}

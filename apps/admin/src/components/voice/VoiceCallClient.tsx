'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import { CONTROL_ROOM_LINE } from '@/lib/control-room-line';
import {
  VOICE_START_EVENT,
  fmtClock,
  iceServers,
  onVoiceChange,
  startRingtone,
  voiceGet,
  voiceOp,
  type VoiceCallRecord,
} from '@/lib/voice-call/signal';

/** Client portal, plus the owner's personal copies of portal pages (/owner/...). */
function isClientCallPath(path: string | null | undefined) {
  return Boolean(path && (path.startsWith('/portal') || path === '/owner' || path.startsWith('/owner/')));
}

type UiState = 'permission' | 'calling' | 'ringing' | 'connected' | 'ended';

const NO_ANSWER_MS = 45_000;

/** Full-screen in-app voice call from the client to the control room (client portal only). */
export function VoiceCallClient() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<UiState>('calling');
  const [note, setNote] = useState<string | null>(null);
  const [offerPhone, setOfferPhone] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [demo, setDemo] = useState(false);

  const callId = useRef<string | null>(null);
  const incidentId = useRef<string | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const seen = useRef(0);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const remoteSet = useRef(false);
  const timers = useRef<number[]>([]);
  const stopRing = useRef<(() => void) | null>(null);
  const stateRef = useRef<UiState>('calling');
  /** SEC-15: bumps on every start/hang-up so a late microphone answer is ignored. */
  const attempt = useRef(0);
  const [micBlocked, setMicBlocked] = useState(false);
  stateRef.current = state;

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    stopRing.current?.();
    stopRing.current = null;
  };

  const teardownMedia = useCallback(() => {
    pc.current?.close();
    pc.current = null;
    mic.current?.getTracks().forEach((t) => t.stop());
    mic.current = null;
    if (audioEl.current) audioEl.current.srcObject = null;
    remoteSet.current = false;
    pendingIce.current = [];
    seen.current = 0;
  }, []);

  const logTimeline = (text: string) => {
    if (incidentId.current) void voiceOp({ op: 'timeline', incidentId: incidentId.current, text }).catch(() => undefined);
  };

  const finish = useCallback(
    (msg: string, opts: { phone?: boolean } = {}) => {
      attempt.current++;
      clearTimers();
      teardownMedia();
      setState('ended');
      setNote(msg);
      setOfferPhone(Boolean(opts.phone));
    },
    [teardownMedia],
  );

  const applyRemote = async (rec: VoiceCallRecord) => {
    const peer = pc.current;
    if (!peer) return;
    const fresh = rec.signals.slice(seen.current).filter((s) => s.from === 'control');
    seen.current = rec.signals.length;
    for (const s of fresh) {
      if (s.kind === 'answer') {
        await peer.setRemoteDescription(s.data as RTCSessionDescriptionInit);
        remoteSet.current = true;
        for (const c of pendingIce.current) await peer.addIceCandidate(c).catch(() => undefined);
        pendingIce.current = [];
      } else if (s.kind === 'ice') {
        if (remoteSet.current) await peer.addIceCandidate(s.data as RTCIceCandidateInit).catch(() => undefined);
        else pendingIce.current.push(s.data as RTCIceCandidateInit);
      }
    }
  };

  const sync = useCallback(async () => {
    const id = callId.current;
    if (!id) return;
    const rec = await voiceGet(id).catch(() => null);
    if (!rec || callId.current !== id) return;
    await applyRemote(rec).catch(() => undefined);
    if (rec.status === 'RINGING' && stateRef.current === 'calling') setState('ringing');
    if (rec.status === 'CONNECTED' && stateRef.current !== 'connected' && stateRef.current !== 'ended') {
      stopRing.current?.();
      stopRing.current = null;
      setState('connected');
    }
    if (['ENDED', 'DECLINED', 'MISSED'].includes(rec.status) && stateRef.current !== 'ended') {
      const wasConnected = stateRef.current === 'connected';
      const msg =
        rec.status === 'DECLINED'
          ? 'The control room declined the call.'
          : rec.status === 'MISSED'
            ? 'No answer from the control room.'
            : wasConnected && rec.endedBy === 'control'
              ? 'The control room ended the call.'
              : 'Call ended.';
      const dur = rec.answeredAt && rec.endedAt ? ` · ${fmtClock(Math.round((rec.endedAt - rec.answeredAt) / 1000))}` : '';
      logTimeline(`Voice call ${rec.status.toLowerCase()}${dur}`);
      finish(msg, { phone: rec.status !== 'ENDED' || !wasConnected });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish]);

  const start = useCallback(
    async (opts: { incidentId?: string | null; incidentRef?: string | null }) => {
      clearTimers();
      teardownMedia();
      const isDemo = isDemoMode();
      setDemo(isDemo);
      setOpen(true);
      // SEC-15: ask for the microphone BEFORE creating the call or ringing.
      const mine = ++attempt.current;
      setState('permission');
      setMicBlocked(false);
      setNote(null);
      setOfferPhone(false);
      setMuted(false);
      setSpeaker(true);
      setElapsed(0);
      incidentId.current = opts.incidentId ?? null;
      const id = `vc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      callId.current = id;
      const user = getSession('client')?.user;
      const callerName = user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Client' : 'Client';

      let stream: MediaStream | null = null;
      let micDenied = false;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch {
        micDenied = true;
        stream = null;
      }
      if (attempt.current !== mine || (stateRef.current as UiState) === 'ended') {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      setState('calling');
      if (micDenied) {
        setMicBlocked(true);
        setMuted(true);
        setNote('Microphone blocked — controller can hear you once allowed');
        setOfferPhone(true);
      }

      try {
        await voiceOp({
          op: 'create',
          call: {
            id,
            callerName,
            callerAccount: user?.email ?? '',
            incidentId: opts.incidentId ?? null,
            incidentRef: opts.incidentRef ?? null,
            demo: isDemo,
          },
        });
      } catch {
        finish('Could not reach the call service.', { phone: true });
        return;
      }
      logTimeline('Client started a voice call to the control room');
      stopRing.current = startRingtone();

      mic.current = stream;

      const peer = new RTCPeerConnection({ iceServers: iceServers() });
      pc.current = peer;
      stream?.getTracks().forEach((t) => peer.addTrack(t, stream!));
      peer.onicecandidate = (ev) => {
        if (ev.candidate) void voiceOp({ op: 'signal', id, signal: { from: 'client', kind: 'ice', data: ev.candidate.toJSON() } }).catch(() => undefined);
      };
      peer.ontrack = (ev) => {
        const el = audioEl.current;
        if (!el) return;
        el.srcObject = ev.streams[0] ?? new MediaStream([ev.track]);
        void el.play().catch(() => undefined);
      };
      try {
        if (!stream) peer.addTransceiver('audio', { direction: 'recvonly' });
        const offer = await peer.createOffer({ offerToReceiveAudio: true });
        await peer.setLocalDescription(offer);
        await voiceOp({ op: 'signal', id, signal: { from: 'client', kind: 'offer', data: { type: offer.type, sdp: offer.sdp } } });
      } catch {
        /* ringing continues; audio may be unavailable */
      }

      // Demo: simulated control-room answer after ~3 s (call state only — no audio peer).
      if (isDemo) {
        timers.current.push(
          window.setTimeout(async () => {
            const rec = await voiceGet(id).catch(() => null);
            if (rec?.status === 'RINGING') await voiceOp({ op: 'answer', id }).catch(() => undefined);
            void sync();
          }, 3000),
        );
      }

      timers.current.push(
        window.setTimeout(async () => {
          const rec = await voiceGet(id).catch(() => null);
          if (rec?.status === 'RINGING') {
            await voiceOp({ op: 'missed', id }).catch(() => undefined);
            logTimeline('Voice call missed (no answer)');
            finish('No answer from the control room after 45 seconds.', { phone: true });
          }
        }, NO_ANSWER_MS),
      );
      void sync();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finish, sync, teardownMedia],
  );

  useEffect(() => {
    const onStart = (e: Event) => {
      if (!isClientCallPath(window.location.pathname)) return;
      if (callId.current && stateRef.current !== 'ended') return;
      void start(((e as CustomEvent).detail ?? {}) as { incidentId?: string | null });
    };
    window.addEventListener(VOICE_START_EVENT, onStart);
    return () => window.removeEventListener(VOICE_START_EVENT, onStart);
  }, [start]);

  useEffect(() => {
    if (!open) return;
    const off = onVoiceChange(() => void sync());
    const poll = window.setInterval(() => void sync(), isDemoMode() ? 700 : 1000);
    return () => {
      off();
      window.clearInterval(poll);
    };
  }, [open, sync]);

  useEffect(() => {
    if (state !== 'connected') return;
    const t0 = Date.now();
    setElapsed(0);
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [state]);

  useEffect(() => {
    mic.current?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }, [muted]);

  useEffect(() => {
    if (audioEl.current) audioEl.current.volume = speaker ? 1 : 0.4;
  }, [speaker]);

  const hangUp = async () => {
    attempt.current++;
    if ((stateRef.current as UiState) === 'ended') {
      setOpen(false);
      return;
    }
    const id = callId.current;
    if (stateRef.current !== 'ended' && id) {
      await voiceOp({ op: 'end', id, by: 'client' }).catch(() => undefined);
      logTimeline(`Client ended the voice call${stateRef.current === 'connected' ? ` · ${fmtClock(elapsed)}` : ' before answer'}`);
    }
    const wasConnected = stateRef.current === 'connected';
    const dur = fmtClock(elapsed);
    callId.current = null;
    clearTimers();
    teardownMedia();
    // Show the call-ended state; the Close button then dismisses the screen.
    finish(wasConnected ? `Call ended · ${dur}` : 'Call ended before answer.');
  };

  useEffect(
    () => () => {
      clearTimers();
      teardownMedia();
    },
    [teardownMedia],
  );

  if (!open || typeof document === 'undefined' || !isClientCallPath(pathname)) return null;

  const statusText = state === 'permission' ? 'Allow microphone to call the control room' : state === 'calling' ? 'Calling…' : state === 'ringing' ? 'Ringing…' : state === 'connected' ? fmtClock(elapsed) : 'Ended';

  return createPortal(
    <div className="vcall" role="dialog" aria-modal="true" aria-label="Call with 4DS Control Room">
      <audio ref={audioEl} autoPlay playsInline />
      <div className="vcall__top">
        <span className="vcall__kicker">In-app voice call{demo ? ' · DEMO CALL' : ''}</span>
      </div>
      <div className="vcall__who">
        <span className={`vcall__avatar${state === 'connected' ? ' is-live' : ''}`} aria-hidden>
          4DS
        </span>
        <h2>Control Room</h2>
        <p className="vcall__sub">4DS · 24/7 response</p>
        <p className={`vcall__status vcall__status--${state}`} aria-live="polite">
          {statusText}
        </p>
        {state === 'connected' || (state === 'ended' && elapsed > 0) ? (
          <p className="vcall__controller" data-controller>Controller: Lerato M. · Control room desk 2</p>
        ) : null}
        {demo && state === 'connected' ? <p className="vcall__demo">DEMO CALL · simulated answer, no audio is carried</p> : null}
        {note ? <p className="vcall__note">{note}</p> : null}
        {offerPhone ? (
          <a className="vcall__phone" href={`tel:${CONTROL_ROOM_LINE.phone}`}>
            Call {CONTROL_ROOM_LINE.display} by phone
          </a>
        ) : null}
      </div>
      <div className="vcall__controls">
        <button type="button" className={`vcall__btn${muted ? ' is-on' : ''}`} onClick={() => setMuted((v) => !v)} disabled={state === 'ended' || micBlocked} aria-pressed={muted} data-mic-locked={micBlocked ? 'true' : undefined}>
          <span aria-hidden>{muted ? '🔇' : '🎙'}</span>
          {micBlocked ? 'Mic blocked' : muted ? 'Unmute' : 'Mute'}
        </button>
        <button type="button" className={`vcall__btn${speaker ? ' is-on' : ''}`} onClick={() => setSpeaker((v) => !v)} disabled={state === 'ended'} aria-pressed={speaker}>
          <span aria-hidden>🔊</span>
          Speaker
        </button>
        <button type="button" className="vcall__btn vcall__btn--end" onClick={() => void hangUp()}>
          <span aria-hidden>✕</span>
          {state === 'ended' ? 'Close' : 'Hang up'}
        </button>
      </div>
    </div>,
    document.body,
  );
}

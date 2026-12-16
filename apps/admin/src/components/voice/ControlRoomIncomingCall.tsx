'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import {
  fmtClock,
  iceServers,
  onVoiceChange,
  startRingtone,
  voiceList,
  voiceOp,
  type VoiceCallRecord,
} from '@/lib/voice-call/signal';

/**
 * Control-room incoming in-app voice call popup + compact in-call bar.
 * Answers client → control room WebRTC audio calls signalled through lib/voice-call/signal.
 */
export function ControlRoomIncomingCall() {
  const [incoming, setIncoming] = useState<VoiceCallRecord | null>(null);
  const [active, setActive] = useState<VoiceCallRecord | null>(null);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [mediaNote, setMediaNote] = useState<string | null>(null);

  const pc = useRef<RTCPeerConnection | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const activeId = useRef<string | null>(null);
  const seen = useRef(0);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const remoteSet = useRef(false);
  const stopRing = useRef<(() => void) | null>(null);

  const teardown = useCallback(() => {
    pc.current?.close();
    pc.current = null;
    mic.current?.getTracks().forEach((t) => t.stop());
    mic.current = null;
    if (audioEl.current) audioEl.current.srcObject = null;
    activeId.current = null;
    seen.current = 0;
    pendingIce.current = [];
    remoteSet.current = false;
  }, []);

  const refresh = useCallback(async () => {
    const calls = await voiceList().catch(() => [] as VoiceCallRecord[]);
    if (activeId.current) {
      const cur = calls.find((c) => c.id === activeId.current);
      if (!cur || !['CONNECTED'].includes(cur.status)) {
        teardown();
        setActive(null);
      } else {
        setActive(cur);
        const peer = pc.current;
        if (peer) {
          const fresh = cur.signals.slice(seen.current).filter((s) => s.from === 'client');
          seen.current = cur.signals.length;
          for (const s of fresh) {
            if (s.kind === 'ice') {
              if (remoteSet.current) await peer.addIceCandidate(s.data as RTCIceCandidateInit).catch(() => undefined);
              else pendingIce.current.push(s.data as RTCIceCandidateInit);
            }
          }
        }
      }
    }
    const ring = calls.filter((c) => c.status === 'RINGING').sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
    setIncoming(activeId.current ? null : ring);
  }, [teardown]);

  useEffect(() => {
    void refresh();
    const off = onVoiceChange(() => void refresh());
    const id = window.setInterval(() => void refresh(), isDemoMode() ? 800 : 1000);
    return () => {
      off();
      window.clearInterval(id);
    };
  }, [refresh]);

  // Ringtone while an incoming call is showing.
  useEffect(() => {
    if (!incoming) {
      stopRing.current?.();
      stopRing.current = null;
      return;
    }
    if (!stopRing.current) stopRing.current = startRingtone();
  }, [incoming]);

  useEffect(() => {
    if (!active?.answeredAt) return;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - (active.answeredAt ?? Date.now())) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [active?.answeredAt, active?.id]);

  useEffect(() => {
    mic.current?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }, [muted]);

  const answer = async () => {
    if (!incoming) return;
    const call = incoming;
    stopRing.current?.();
    stopRing.current = null;
    activeId.current = call.id;
    setIncoming(null);
    setMuted(false);
    setMediaNote(null);
    await voiceOp({ op: 'answer', id: call.id }).catch(() => undefined);
    if (call.incidentId) void voiceOp({ op: 'timeline', incidentId: call.incidentId, text: 'Control room answered the client voice call' }).catch(() => undefined);
    setActive({ ...call, status: 'CONNECTED', answeredAt: Date.now() });

    // Demo calls are answered as state only; a real client peer is needed for audio.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      mic.current = stream;
      const peer = new RTCPeerConnection({ iceServers: iceServers() });
      pc.current = peer;
      stream.getTracks().forEach((t) => peer.addTrack(t, stream));
      peer.onicecandidate = (ev) => {
        if (ev.candidate) void voiceOp({ op: 'signal', id: call.id, signal: { from: 'control', kind: 'ice', data: ev.candidate.toJSON() } }).catch(() => undefined);
      };
      peer.ontrack = (ev) => {
        const el = audioEl.current;
        if (!el) return;
        el.srcObject = ev.streams[0] ?? new MediaStream([ev.track]);
        void el.play().catch(() => undefined);
      };
      const rec = (await voiceList()).find((c) => c.id === call.id) ?? call;
      const offer = rec.signals.find((s) => s.from === 'client' && s.kind === 'offer');
      seen.current = rec.signals.length;
      if (offer) {
        await peer.setRemoteDescription(offer.data as RTCSessionDescriptionInit);
        remoteSet.current = true;
        for (const s of rec.signals.filter((x) => x.from === 'client' && x.kind === 'ice')) {
          await peer.addIceCandidate(s.data as RTCIceCandidateInit).catch(() => undefined);
        }
        const answerDesc = await peer.createAnswer();
        await peer.setLocalDescription(answerDesc);
        await voiceOp({ op: 'signal', id: call.id, signal: { from: 'control', kind: 'answer', data: { type: answerDesc.type, sdp: answerDesc.sdp } } });
      } else if (call.demo) {
        setMediaNote('DEMO CALL · no audio');
      }
    } catch (e) {
      const name = (e as { name?: string })?.name;
      setMediaNote(call.demo ? 'DEMO CALL · no audio' : name === 'NotAllowedError' ? 'Microphone blocked — you can hear but not talk' : 'Microphone unavailable');
    }
    void refresh();
  };

  const decline = async () => {
    if (!incoming) return;
    stopRing.current?.();
    stopRing.current = null;
    await voiceOp({ op: 'decline', id: incoming.id }).catch(() => undefined);
    if (incoming.incidentId) void voiceOp({ op: 'timeline', incidentId: incoming.incidentId, text: 'Control room declined the client voice call' }).catch(() => undefined);
    setIncoming(null);
  };

  const hangUp = async () => {
    const id = activeId.current;
    if (id) {
      await voiceOp({ op: 'end', id, by: 'control' }).catch(() => undefined);
      if (active?.incidentId) void voiceOp({ op: 'timeline', incidentId: active.incidentId, text: `Control room ended the voice call · ${fmtClock(elapsed)}` }).catch(() => undefined);
    }
    teardown();
    setActive(null);
  };

  useEffect(() => () => {
    stopRing.current?.();
    teardown();
  }, [teardown]);

  if (!incoming && !active) return <audio ref={audioEl} autoPlay hidden />;

  return (
    <>
      <audio ref={audioEl} autoPlay hidden />
      {incoming ? (
        <aside className="cr-vcall" role="alertdialog" aria-live="assertive" aria-label="Incoming client call">
          <div className="cr-vcall__head">
            <span className="cr-vcall__avatar" aria-hidden>✆</span>
            <div className="cr-vcall__meta">
              <small>Incoming in-app call{incoming.demo ? ' · DEMO' : ''}</small>
              <strong>{incoming.callerName}</strong>
              <span>{incoming.callerAccount || 'Client account'}{incoming.incidentId ? ` · Incident ${incoming.incidentRef ?? incoming.incidentId}` : ''}</span>
            </div>
          </div>
          <div className="cr-vcall__row">
            <button type="button" className="cr-vcall__btn cr-vcall__btn--decline" onClick={() => void decline()}>Decline</button>
            <button type="button" className="cr-vcall__btn cr-vcall__btn--answer" onClick={() => void answer()}>Answer</button>
          </div>
        </aside>
      ) : active ? (
        <aside className="cr-vcall cr-vcall--bar" role="region" aria-label="Active client call">
          <span className="cr-vcall__dot" aria-hidden />
          <div className="cr-vcall__meta">
            <strong>{active.callerName}</strong>
            <span>
              {fmtClock(elapsed)}
              {active.incidentId ? ` · ${active.incidentRef ?? active.incidentId}` : ''}
              {active.demo ? ' · DEMO CALL' : ''}
              {mediaNote ? ` · ${mediaNote}` : ''}
            </span>
          </div>
          <button type="button" className={`cr-vcall__mini${muted ? ' is-on' : ''}`} onClick={() => setMuted((v) => !v)} aria-pressed={muted}>
            {muted ? 'Unmute' : 'Mute'}
          </button>
          <button type="button" className="cr-vcall__mini cr-vcall__mini--end" onClick={() => void hangUp()}>Hang up</button>
        </aside>
      ) : null}
    </>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type CallState = 'permission' | 'ringing' | 'connected' | 'ended';

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** iOS-style in-app voice call for family members and group chats. Asks for the microphone BEFORE ringing. */
export function ChatCallOverlay({
  title,
  subtitle,
  initials,
  group,
  phone,
  onClose,
}: {
  title: string;
  subtitle: string;
  initials: string;
  group?: boolean;
  phone?: string | null;
  onClose: () => void;
}) {
  const [state, setState] = useState<CallState>('permission');
  const [micBlocked, setMicBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    let ringTimer: number | undefined;
    (async () => {
      let denied = false;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (!alive.current) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
      } catch {
        denied = true;
      }
      if (!alive.current) return;
      if (denied) {
        setMicBlocked(true);
        setMuted(true);
      }
      // Ring only after the microphone prompt has been answered.
      setState('ringing');
      ringTimer = window.setTimeout(() => {
        if (alive.current) setState((cur) => (cur === 'ringing' ? 'connected' : cur));
      }, 2600);
    })();
    return () => {
      alive.current = false;
      if (ringTimer) window.clearTimeout(ringTimer);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  useEffect(() => {
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }, [muted]);

  useEffect(() => {
    if (state !== 'connected') return;
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [state]);

  function end() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState('ended');
    window.setTimeout(onClose, 450);
  }

  const status =
    state === 'permission'
      ? 'Allow microphone to start the call'
      : state === 'ringing'
        ? group
          ? 'Calling group…'
          : 'Ringing…'
        : state === 'connected'
          ? fmt(elapsed)
          : 'Call ended';

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="ucall" role="dialog" aria-modal="true" aria-label={`Call ${title}`} data-chat-call>
      <div className="ucall__top">
        <span className="ucall__kind">{group ? 'Group voice call' : 'Voice call'}</span>
      </div>
      <div className="ucall__who">
        <span className={`ucall__avatar${state === 'connected' ? ' is-live' : ''}`} aria-hidden>
          {group ? (
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="8" r="3.2" />
              <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
              <circle cx="16.5" cy="9" r="2.6" />
              <path d="M15.5 14.2c2.6 0 4.4 1.6 5 4.3" />
            </svg>
          ) : (
            initials
          )}
        </span>
        <strong className="ucall__name">{title}</strong>
        <span className="ucall__sub">{subtitle}</span>
        <span className="ucall__status" aria-live="polite">
          {status}
        </span>
        {micBlocked ? (
          <div className="ucall__blocked" role="status">
            <span>Microphone blocked — you are muted on this call.</span>
            {phone ? (
              <a href={`tel:${phone}`}>Call by phone instead</a>
            ) : (
              <a href="tel:+27110000000">Call the control room line</a>
            )}
          </div>
        ) : null}
      </div>
      <div className="ucall__controls">
        <button type="button" className={`ucall__btn${muted ? ' is-on' : ''}`} onClick={() => setMuted((v) => !v)} disabled={micBlocked || state === 'ended'} aria-pressed={muted} aria-label={muted ? 'Unmute' : 'Mute'}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
            {muted || micBlocked ? <path d="M4 4l16 16" /> : null}
          </svg>
          <small>{muted ? 'Unmute' : 'Mute'}</small>
        </button>
        <button type="button" className="ucall__btn ucall__btn--end" onClick={end} aria-label="End call">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden>
            <path d="M12 9c-2.4 0-4.7.5-6.7 1.5-.8.4-1.3 1.2-1.3 2.1v1.6c0 .8.7 1.4 1.5 1.3l2.6-.4c.7-.1 1.2-.7 1.2-1.4v-1.3c1.7-.6 3.6-.6 5.3 0v1.3c0 .7.5 1.3 1.2 1.4l2.6.4c.8.1 1.5-.5 1.5-1.3v-1.6c0-.9-.5-1.7-1.3-2.1C16.7 9.5 14.4 9 12 9z" transform="rotate(135 12 12)" />
          </svg>
          <small>End</small>
        </button>
        <button type="button" className={`ucall__btn${speaker ? ' is-on' : ''}`} onClick={() => setSpeaker((v) => !v)} disabled={state === 'ended'} aria-pressed={speaker} aria-label="Speaker">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" />
            <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
          </svg>
          <small>Speaker</small>
        </button>
      </div>
    </div>,
    document.body,
  );
}

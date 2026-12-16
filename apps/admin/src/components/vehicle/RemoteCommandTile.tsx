'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export type RemoteTone = 'secure' | 'caution' | 'danger' | 'start' | 'neutral';
export type RemotePhase = 'idle' | 'loading' | 'success' | 'error';

/**
 * Vehicle remote command button: action-coloured icon, current state vs
 * action label, visible hold-to-confirm ring + fill, and pending / done /
 * failed states. Tap when `holdMs` is unset.
 */
export function RemoteCommandTile({
  action,
  detail,
  tone,
  icon,
  phase = 'idle',
  holdMs,
  current,
  currentLabel = 'Current state',
  disabled,
  pulse,
  onActivate,
}: {
  action: string;
  detail: string;
  tone: RemoteTone;
  icon: ReactNode;
  phase?: RemotePhase;
  holdMs?: number;
  /** This tile represents the vehicle's present state — shown as a badge, not an action. */
  current?: boolean;
  currentLabel?: string;
  disabled?: boolean;
  /** Animate the icon (e.g. horn active) */
  pulse?: boolean;
  onActivate: () => void;
}) {
  const [p, setP] = useState(0);
  const raf = useRef<number | null>(null);
  const t0 = useRef(0);
  const fired = useRef(false);
  const blocked = disabled || phase === 'loading' || current;

  const stop = useCallback(() => {
    if (raf.current != null) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (!fired.current) setP(0);
  }, []);
  useEffect(() => () => stop(), [stop]);

  const begin = () => {
    if (blocked) return;
    if (!holdMs) {
      onActivate();
      return;
    }
    fired.current = false;
    t0.current = performance.now();
    const tick = (now: number) => {
      const v = Math.min(1, (now - t0.current) / holdMs);
      setP(v);
      if (v >= 1) {
        fired.current = true;
        raf.current = null;
        try {
          navigator.vibrate?.(40);
        } catch {
          /* ignore */
        }
        onActivate();
        window.setTimeout(() => {
          fired.current = false;
          setP(0);
        }, 250);
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  const holding = p > 0 && p < 1;
  const secs = holdMs ? `${(holdMs / 1000).toFixed(holdMs % 1000 ? 1 : 0)}s` : '';
  const foot =
    phase === 'loading'
      ? 'Sending…'
      : phase === 'success'
        ? 'Done'
        : phase === 'error'
          ? 'Failed — try again'
          : current
            ? currentLabel
            : holding
              ? 'Keep holding…'
              : holdMs
                ? `Hold ${secs}`
                : 'Tap';

  return (
    <button
      type="button"
      className={[
        'rc-tile',
        `rc-tile--${tone}`,
        `is-${phase}`,
        current ? 'is-current' : '',
        holding ? 'is-holding' : '',
        pulse ? 'is-pulse' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ['--rc-p' as string]: `${p * 100}%`, ['--rc-deg' as string]: `${p * 360}deg` }}
      disabled={Boolean(disabled) || phase === 'loading'}
      aria-disabled={current || undefined}
      aria-label={`${action}. ${detail}. ${current ? currentLabel : holdMs ? `Press and hold ${secs}` : 'Tap to send'}`}
      onPointerDown={(e) => {
        if (holdMs) e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => holdMs && e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') stop();
      }}
    >
      <span className="rc-tile__fill" aria-hidden />
      <span className="rc-tile__main">
      <span className="rc-tile__icon" aria-hidden>
        <span className="rc-tile__ring" />
        {phase === 'loading' ? <span className="rc-tile__spin" /> : phase === 'success' ? <Check /> : phase === 'error' ? <Cross /> : icon}
      </span>
      <span className="rc-tile__copy">
        <strong className="rc-tile__action">{action}</strong>
        <span className="rc-tile__detail">{detail}</span>
      </span>
      </span>
      <span className="rc-tile__foot">
        {holdMs && !current && phase === 'idle' ? <HoldGlyph /> : null}
        {foot}
      </span>
    </button>
  );
}

/** Group header: "Doors · Locked" */
export function RemoteStateStrip({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone: RemoteTone;
  icon?: ReactNode;
}) {
  return (
    <div className={`rc-state rc-state--${tone}`}>
      {icon ? <span className="rc-state__icon">{icon}</span> : <span className="rc-state__dot" />}
      <span className="rc-state__label">{label}</span>
      <strong className="rc-state__value">{value}</strong>
    </div>
  );
}

function Check() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
function Cross() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
function HoldGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export const LIVE_SYNC_EVENT = 'live-sync-pulse';

/** Briefly show "Syncing…" on every mounted pill (call after an action). */
export function pulseLiveSync() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LIVE_SYNC_EVENT));
}

/** Tiny autonomous-feeling sync indicator: pulses "Syncing…" periodically and after actions. */
export function LiveSyncPill({ intervalMs = 13000, className = '' }: { intervalMs?: number; className?: string }) {
  const [syncing, setSyncing] = useState(false);
  const timer = useRef<number | null>(null);
  const kick = useCallback(() => {
    setSyncing(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSyncing(false), 1600);
  }, []);
  useEffect(() => {
    const id = window.setInterval(kick, intervalMs);
    window.addEventListener(LIVE_SYNC_EVENT, kick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(LIVE_SYNC_EVENT, kick);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [intervalMs, kick]);
  return (
    <span data-tour="live-sync" className={`live-sync${syncing ? ' is-syncing' : ''} ${className}`.trim()} role="status" data-live-sync>
      {syncing ? <i className="live-sync__spin" aria-hidden /> : <i className="live-sync__dot" aria-hidden />}
      {syncing ? 'Syncing…' : 'Synced · live'}
    </span>
  );
}

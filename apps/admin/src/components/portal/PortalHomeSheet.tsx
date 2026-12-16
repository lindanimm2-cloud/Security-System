'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useBottomSheet } from '@/hooks/useBottomSheet';
import { clientApi } from '@/lib/api-client';
import { HOUSE_STATUS_META, type HouseStatus } from '@/lib/nexus-demo/places';
import { alarmStatusLabel } from '@/lib/sa-alarm';

/** Bottom card for a property selected on the live map. */
export function PortalHomeSheet({
  propertyId,
  name,
  alias,
  status,
  alarmStatus,
  lastEvent,
  onChanged,
}: {
  propertyId: string;
  name: string;
  alias: string;
  status: HouseStatus;
  alarmStatus: string;
  lastEvent?: string | null;
  onChanged?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const meta = HOUSE_STATUS_META[status];
  const armedNow = status === 'armed' || status === 'stay';
  const sheet = useBottomSheet<HTMLDivElement>(propertyId);

  async function setMode(mode: 'ARMED' | 'ARMED_STAY' | 'DISARMED') {
    setBusy(true);
    setMsg(null);
    try {
      await clientApi.patch(`/client/properties/${propertyId}/alarm`, { status: mode });
      setMsg(alarmStatusLabel(mode));
      onChanged?.();
    } catch {
      setMsg('Alarm panel unreachable');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="portal-live-sheet portal-home-sheet sheet-drag"
      ref={sheet.ref}
      data-snap={sheet.snap}
      style={{ ['--hs-c' as string]: meta.color }}
    >
      <div className="sheet-drag__zone" {...sheet.dragProps}>
      <button className="portal-live-sheet__grab sheet-drag__handle" {...sheet.handleProps} />
      <div className="portal-live-sheet__head">
        <div className="portal-live-sheet__title">
          <span className={`portal-home-sheet__icon hm-tone--${status}`} aria-hidden>
            <HouseGlyph />
          </span>
          <div>
            <h2>{name}</h2>
            <p data-sheet-peek>
              <span className="portal-home-sheet__dot" aria-hidden />
              {meta.label}
              {status === 'panic' || status === 'alarm' ? ' · control room notified' : ''}
            </p>
            <p className="portal-live-sheet__address">{alias}</p>
          </div>
        </div>
      </div>
      </div>
      <div className="portal-live-sheet__actions">
        {armedNow ? (
          <button type="button" className="portal-live-action" disabled={busy} onClick={() => void setMode('DISARMED')}>
            <span className="portal-live-action__icon" aria-hidden>
              <ShieldOff />
            </span>
            {busy ? 'Working…' : 'Disarm'}
          </button>
        ) : (
          <button type="button" className="portal-live-action portal-home-sheet__arm" disabled={busy} onClick={() => void setMode('ARMED')}>
            <span className="portal-live-action__icon" aria-hidden>
              <ShieldOn />
            </span>
            {busy ? 'Working…' : 'Arm away'}
          </button>
        )}
        <Link href="/portal/home" className="portal-live-action">
          <span className="portal-live-action__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 7h12v10H3zM15 11l6-3v8l-6-3" />
            </svg>
          </span>
          Cameras
        </Link>
        <Link href="/portal/dashboard" className="portal-live-action">
          <span className="portal-live-action__icon" aria-hidden>
            <HouseGlyph size={16} />
          </span>
          Dashboard
        </Link>
      </div>
      {msg ? <p className="portal-home-sheet__msg">{msg}</p> : null}
      <div className="sheet-drag__full" data-sheet-full>
        <button type="button" className="sheet-drag__more" onClick={() => sheet.setSnap(sheet.snap === 'full' ? 'compact' : 'full')}>
          Details <span aria-hidden>{sheet.snap === 'full' ? '▾' : '▴'}</span>
        </button>
        {lastEvent ? <p className="portal-home-sheet__event">Last event · {lastEvent}</p> : null}
        <p className="portal-home-sheet__raw">Panel status: {alarmStatusLabel(alarmStatus)}</p>
      </div>
    </div>
  );
}

export function HouseGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
      <path d="M12 3.2 2.8 10.6a1 1 0 0 0 1.25 1.56L5 11.4V19a2 2 0 0 0 2 2h3.5v-5.5h3V21H17a2 2 0 0 0 2-2v-7.6l.95.76a1 1 0 0 0 1.25-1.56L12 3.2Z" />
    </svg>
  );
}
function ShieldOn() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l7 3v5c0 4.4-3 8.3-7 9.5C8 19.3 5 15.4 5 11V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}
function ShieldOff() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l7 3v5c0 4.4-3 8.3-7 9.5C8 19.3 5 15.4 5 11V6z" />
      <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
    </svg>
  );
}

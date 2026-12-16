'use client';

import { useState } from 'react';
import { HoldToActivate } from '@/components/ops/EmergencyMode';
import {
  HOME_MODE_LABEL,
  ZONE_STATUS_LABEL,
  blockingZones,
  homeStatusKey,
  setHomeMode,
  toggleZoneBypass,
  useHomeSecurity,
  zoneStatus,
} from '@/lib/home-security-demo';

/** Which home camera covers each alarm zone (shown as a small camera tag). */
const ZONE_CAMERA: Record<string, string> = {
  z1: 'Front gate cam',
  z2: 'Garage cam',
  z5: 'Driveway / back yard cams',
};

/** Compact arm row under the Home · CCTV chip. Same store as the home alarm card. */
export function CameraHomeArmRow() {
  const s = useHomeSecurity();
  const [msg, setMsg] = useState<string | null>(null);
  const key = homeStatusKey(s);
  const armed = s.mode !== 'DISARMED';
  const blocked = blockingZones(s);
  const arm = (mode: 'ARMED' | 'ARMED_STAY') => {
    const r = setHomeMode(mode);
    setMsg(r.ok ? null : r.message);
  };
  return (
    <div className={`ccam-alarm ccam-alarm--${key}`} data-cam-alarm-row data-home-status={key}>
      <div className="ccam-alarm__top">
        <span className="ccam-alarm__title">Home alarm</span>
        <span className={`ccam-alarm__pill ccam-alarm__pill--${key}`}>
          <i aria-hidden />
          {s.panic ? 'HOME PANIC' : HOME_MODE_LABEL[s.mode]}
        </span>
      </div>
      <div className="ccam-alarm__btns" role="group" aria-label="Home alarm mode">
        <button type="button" className={`ccam-alarm__btn ccam-alarm__btn--arm${s.mode === 'ARMED' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED'} onClick={() => arm('ARMED')}>
          Arm (away)
        </button>
        <button type="button" className={`ccam-alarm__btn ccam-alarm__btn--stay${s.mode === 'ARMED_STAY' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED_STAY'} onClick={() => arm('ARMED_STAY')}>
          Arm stay
        </button>
        {armed ? (
          <HoldToActivate
            className="ccam-alarm__btn ccam-alarm__btn--disarm"
            label="Disarm · hold"
            holdLabel="Keep holding…"
            holdMs={1200}
            tone="neutral"
            hideHint
            keepLabel
            onActivate={() => {
              setHomeMode('DISARMED');
              setMsg(null);
            }}
          />
        ) : (
          <button type="button" className="ccam-alarm__btn ccam-alarm__btn--disarm is-on" disabled aria-pressed>
            Disarmed
          </button>
        )}
      </div>
      {msg ? <p className="ccam-alarm__msg">{msg}</p> : blocked.length && !armed ? <p className="ccam-alarm__msg">{blocked.map((z) => z.name).join(', ')} open · bypass to arm away</p> : null}
    </div>
  );
}

/** Collapsible zones card (status + Bypass switches only) at the bottom of the Home camera section. Same store as the home alarm card. */
export function CameraHomeZonesCard() {
  const s = useHomeSecurity();
  const [openCard, setOpenCard] = useState(true);
  const key = homeStatusKey(s);
  const bypassed = s.zones.filter((z) => z.bypassed).length;
  return (
    <section className="ccam-zones" data-cam-zones>
      <button type="button" className="ccam-zones__head" aria-expanded={openCard} onClick={() => setOpenCard((v) => !v)}>
        <span>
          <strong>Alarm &amp; zones</strong>
          <small>{s.zones.length} zones{bypassed ? ` · ${bypassed} bypassed` : ''}</small>
        </span>
        <span className={`ccam-alarm__pill ccam-alarm__pill--${key}`}>
          <i aria-hidden />
          {s.panic ? 'HOME PANIC' : HOME_MODE_LABEL[s.mode]}
        </span>
        <span className={`ccam-zones__chev${openCard ? ' is-open' : ''}`} aria-hidden>⌄</span>
      </button>
      {openCard ? (
        <div className="ccam-zones__body">
          <ul className="ccam-zones__list">
            {s.zones.map((z) => {
              const zs = zoneStatus(z);
              return (
                <li key={z.id} className={`ccam-zones__zone is-${zs}`}>
                  <span className="ccam-zones__name">
                    {z.name}
                    {ZONE_CAMERA[z.id] ? <small>{ZONE_CAMERA[z.id]}</small> : null}
                  </span>
                  <span className={`ccam-zones__st ccam-zones__st--${zs}`}>
                    <i aria-hidden />
                    {ZONE_STATUS_LABEL[zs]}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={z.bypassed}
                    aria-label={`Bypass ${z.name}`}
                    className={`ccam-zones__bypass${z.bypassed ? ' is-on' : ''}`}
                    onClick={() => toggleZoneBypass(z.id)}
                  >
                    <span />
                    Bypass
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

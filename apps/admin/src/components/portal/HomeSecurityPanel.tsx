'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { HoldToActivate } from '@/components/ops/EmergencyMode';
import { HouseGlyph } from '@/components/portal/PortalHomeSheet';
import { personalHomeAlias } from '@/lib/owner-personal';
import {
  GATE_STATUS_LABEL,
  HOME_ALIAS,
  ZONE_STATUS_LABEL,
  blockingZones,
  clearHomePanic,
  closeGate,
  homeStatusKey,
  silenceSiren,
  sirenOn,
  soundSiren,
  openGate,
  setHomeMode,
  startHomePanic,
  toggleZoneBypass,
  toggleZoneOpen,
  useHomeSecurity,
  zoneStatus,
} from '@/lib/home-security-demo';

const STATUS_TEXT = { armed: 'Armed away', stay: 'Armed stay', night: 'Armed night', disarmed: 'Disarmed', panic: 'HOME PANIC' } as const;

function clock(at: number) {
  return new Date(at).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
}

/** Arm / Arm stay / Disarm, zones with bypass, remote gate, home panic and activity log. */
export function HomeSecurityPanel({
  compact = false,
  alias,
  camerasHref = '/portal/cameras',
  title = 'Home',
  layoutHref,
}: {
  compact?: boolean;
  alias?: string;
  camerasHref?: string;
  title?: string;
  /** Opens the 3D house layout (Home Security page). */
  layoutHref?: string;
}) {
  const [ownerAlias, setOwnerAlias] = useState<string | null>(null);
  useEffect(() => {
    setOwnerAlias(personalHomeAlias(HOME_ALIAS));
  }, []);
  const shownAlias = alias ?? ownerAlias ?? HOME_ALIAS;
  const s = useHomeSecurity();
  const [msg, setMsg] = useState<string | null>(null);
  const key = homeStatusKey(s);
  const blocked = blockingZones(s);
  const armed = s.mode !== 'DISARMED';
  const siren = sirenOn(s);

  function arm(mode: 'ARMED' | 'ARMED_STAY' | 'ARMED_NIGHT') {
    const r = setHomeMode(mode);
    setMsg(r.ok ? null : r.message);
  }

  return (
    <section className={`hsec hsec--${key}${compact ? ' hsec--compact' : ''}`} data-home-status={key} aria-label="Home security">
      <header className="hsec__head">
        <span className="hsec__house" aria-hidden>
          <HouseGlyph size={20} />
        </span>
        <div className="hsec__title">
          <strong>{title}</strong>
          <small>{shownAlias}</small>
        </div>
        <span className={`hsec__status hsec__status--${key}`}>
          <i aria-hidden />
          {STATUS_TEXT[key]}
        </span>
      </header>

      {s.panic ? (
        <div className="hsec__panic" role="alert">
          <b>Home panic active</b>
          <span>{s.panicZone ? `Triggered zone: ${s.panicZone}` : 'Panic button'} · control room notified</span>
          <HoldToActivate className="hsec__btn hsec__btn--clear" label="Hold to clear panic" holdMs={1200} tone="warn" onActivate={() => clearHomePanic()} />
        </div>
      ) : null}

      <div className="hsec__modes" role="group" aria-label="Arm mode">
        <button type="button" className={`hsec__mode${s.mode === 'ARMED' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED'} onClick={() => arm('ARMED')}>
          Away
        </button>
        <button type="button" className={`hsec__mode hsec__mode--stay${s.mode === 'ARMED_STAY' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED_STAY'} onClick={() => arm('ARMED_STAY')}>
          Stay
        </button>
        <button type="button" className={`hsec__mode hsec__mode--night${s.mode === 'ARMED_NIGHT' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED_NIGHT'} onClick={() => arm('ARMED_NIGHT')}>
          Night
        </button>
        {armed ? (
          <HoldToActivate
            className="hsec__mode hsec__mode--disarm"
            label="Disarm"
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
          <button type="button" className="hsec__mode hsec__mode--disarm is-on" aria-pressed disabled>
            Disarmed
          </button>
        )}
      </div>
      {msg ? <p className="hsec__msg">{msg}</p> : blocked.length && s.mode === 'DISARMED' ? <p className="hsec__msg">{blocked.map((z) => z.name).join(', ')} open · bypass to arm away</p> : null}

      <div className="hsec__sec">
        <p className="hsec__kicker">
          Zones <small>{s.zones.length} · tap status to simulate open</small>
        </p>
        <ul className="hsec__zones">
          {s.zones.map((z) => {
            const zs = zoneStatus(z);
            return (
              <li key={z.id} className={`hsec__zone hsec__zone--${zs}`}>
                <span className="hsec__zone-name">{z.name}</span>
                <button type="button" className={`hsec__zone-st hsec__zone-st--${zs}`} onClick={() => toggleZoneOpen(z.id)} disabled={z.bypassed || z.triggered}>
                  <i aria-hidden />
                  {ZONE_STATUS_LABEL[zs]}
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={z.bypassed}
                  aria-label={`Bypass ${z.name}`}
                  className={`hsec__bypass${z.bypassed ? ' is-on' : ''}`}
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

      <div className="hsec__gate" data-gate={s.gate}>
        <div className="hsec__gate-txt">
          <p className="hsec__kicker">Front gate</p>
          <strong className={`hsec__gate-st hsec__gate-st--${s.gate}`}>
            <i aria-hidden />
            {GATE_STATUS_LABEL[s.gate]}
          </strong>
        </div>
        {s.gate === 'closed' ? (
          <HoldToActivate className="hsec__btn hsec__btn--gate" label="Open gate · hold" holdLabel="Keep holding…" holdMs={1000} tone="neutral" hideHint keepLabel onActivate={() => openGate()} />
        ) : s.gate === 'open' ? (
          <button type="button" className="hsec__btn hsec__btn--gate" onClick={() => closeGate()}>
            Close gate
          </button>
        ) : (
          <button type="button" className="hsec__btn hsec__btn--gate" disabled>
            {GATE_STATUS_LABEL[s.gate]}
          </button>
        )}
      </div>

      <div className="hsec__row">
        {s.panic ? null : (
          <HoldToActivate className="hsec__btn hsec__btn--panic" label="Home panic · hold" holdLabel="Keep holding…" holdMs={1500} tone="danger" hideHint keepLabel onActivate={() => startHomePanic()} />
        )}
        {siren ? (
          <button type="button" className="hsec__btn hsec__btn--siren is-on" onClick={() => silenceSiren()}>
            Siren on · tap to silence
          </button>
        ) : (
          <HoldToActivate className="hsec__btn hsec__btn--siren" label="Siren · hold" holdLabel="Keep holding…" holdMs={1200} tone="warn" hideHint keepLabel onActivate={() => soundSiren()} />
        )}
      </div>
      <div className="hsec__row">
        <Link href={camerasHref} className="hsec__btn hsec__btn--cams">
          Home cameras
        </Link>
        {layoutHref ? (
          <Link href={layoutHref} className="hsec__btn hsec__btn--layout" data-house-3d-link>
            3D layout
          </Link>
        ) : null}
      </div>

      <div className="hsec__sec">
        <p className="hsec__kicker">Activity log</p>
        <ul className="hsec__log">
          {s.log.slice(0, compact ? 4 : 8).map((e, i) => (
            <li key={`${e.at}-${i}`}>
              <time>{clock(e.at)}</time>
              <span>{e.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

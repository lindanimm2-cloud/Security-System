'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { LiveStatusTicker } from '@/components/LiveStatusTicker';
import { LiveSyncPill, pulseLiveSync } from '@/components/LiveSyncPill';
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


const ico = { viewBox: '0 0 24 24', width: 15, height: 15, fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
function ModeIcon({ kind }: { kind: 'away' | 'stay' | 'night' | 'disarm' }) {
  if (kind === 'away') return (<svg {...ico} className="hsec__ico hsec__ico--away"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" /></svg>);
  if (kind === 'stay') return (<svg {...ico} className="hsec__ico hsec__ico--stay"><path d="M4 11l8-7 8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-5h4v5" /></svg>);
  if (kind === 'night') return (<svg {...ico} className="hsec__ico hsec__ico--night"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>);
  return (<svg {...ico} className="hsec__ico hsec__ico--disarm"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></svg>);
}
function PanicIcon() {
  return (<svg {...ico} className="hsec__ico hsec__ico--panic"><path d="M12 3l9 16H3l9-16z" /><path d="M12 9.5v4M12 16.3v.2" /></svg>);
}
function SirenIcon() {
  return (<svg {...ico} className="hsec__ico hsec__ico--siren"><path d="M6 17v-5a6 6 0 0 1 12 0v5" /><path d="M4 17h16v3H4z" /><path d="M12 3v2M4.5 6.5l1.4 1.4M19.5 6.5l-1.4 1.4" /></svg>);
}
function GateIcon() {
  return (<svg {...ico} className="hsec__ico hsec__ico--gate"><rect x="4" y="5" width="16" height="14" rx="1.5" /><path d="M8 5v14M12 5v14M16 5v14" /></svg>);
}
function CamsIcon() {
  return (<svg {...ico} className="hsec__ico hsec__ico--cams"><rect x="3" y="7" width="13" height="10" rx="2" /><path d="M16 10.5l5-2.5v8l-5-2.5" /></svg>);
}
function LayoutIcon() {
  return (<svg {...ico} className="hsec__ico hsec__ico--layout"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></svg>);
}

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
  cctv,
}: {
  compact?: boolean;
  alias?: string;
  camerasHref?: string;
  title?: string;
  /** Opens the 3D house layout (Home Security page). */
  layoutHref?: string;
  /** Live map Home sheet: compact CCTV preview rendered above the activity log. */
  cctv?: ReactNode;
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
    pulseLiveSync();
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
          <HoldToActivate className="hsec__btn hsec__btn--clear" label="Hold to clear panic" holdMs={1200} tone="warn" onActivate={() => { pulseLiveSync(); clearHomePanic() }}>
            <PanicIcon />
            Hold to clear panic
          </HoldToActivate>
        </div>
      ) : null}

      {compact ? (
        <div className="hsec__live" data-home-live-strip>
          <LiveSyncPill />
          <LiveStatusTicker
            items={[
              'Autonomous telemetry active',
              `${s.zones.length} zones monitored`,
              s.panic ? 'Home panic active' : `Home ${STATUS_TEXT[key].toLowerCase()}`,
              s.zones.some((z) => z.bypassed) ? `${s.zones.filter((z) => z.bypassed).length} zones bypassed` : 'All zones reporting',
              'Signal strong',
              'Control room link encrypted',
              'Vehicle GPS synced',
            ]}
          />
        </div>
      ) : null}
      <div className="hsec__modes" role="group" aria-label="Arm mode">
        <button type="button" className={`hsec__mode${s.mode === 'ARMED' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED'} onClick={() => arm('ARMED')}>
          <ModeIcon kind="away" />
          Away
        </button>
        <button type="button" className={`hsec__mode hsec__mode--stay${s.mode === 'ARMED_STAY' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED_STAY'} onClick={() => arm('ARMED_STAY')}>
          <ModeIcon kind="stay" />
          Stay
        </button>
        <button type="button" className={`hsec__mode hsec__mode--night${s.mode === 'ARMED_NIGHT' ? ' is-on' : ''}`} aria-pressed={s.mode === 'ARMED_NIGHT'} onClick={() => arm('ARMED_NIGHT')}>
          <ModeIcon kind="night" />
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
              pulseLiveSync();
              setHomeMode('DISARMED');
              setMsg(null);
            }}
          >
            <ModeIcon kind="disarm" />
            Disarm
          </HoldToActivate>
        ) : (
          <button type="button" className="hsec__mode hsec__mode--disarm is-on" aria-pressed disabled>
            <ModeIcon kind="disarm" />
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
          <HoldToActivate className="hsec__btn hsec__btn--gate" label="Open gate · hold" holdLabel="Keep holding…" holdMs={1000} tone="neutral" hideHint keepLabel onActivate={() => { pulseLiveSync(); openGate() }}>
            <GateIcon />
            Open gate · hold
          </HoldToActivate>
        ) : s.gate === 'open' ? (
          <button type="button" className="hsec__btn hsec__btn--gate" onClick={() => { pulseLiveSync(); closeGate(); }}>
            <GateIcon />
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
          <HoldToActivate className="hsec__btn hsec__btn--panic" label="Home panic · hold" holdLabel="Keep holding…" holdMs={1500} tone="danger" hideHint keepLabel onActivate={() => { pulseLiveSync(); startHomePanic() }}>
            <PanicIcon />
            Home panic · hold
          </HoldToActivate>
        )}
        {siren ? (
          <button type="button" className="hsec__btn hsec__btn--siren is-on" onClick={() => { pulseLiveSync(); silenceSiren(); }}>
            <SirenIcon />
            Siren on · tap to silence
          </button>
        ) : (
          <HoldToActivate className="hsec__btn hsec__btn--siren" label="Siren · hold" holdLabel="Keep holding…" holdMs={1200} tone="warn" hideHint keepLabel onActivate={() => { pulseLiveSync(); soundSiren() }}>
            <SirenIcon />
            Siren · hold
          </HoldToActivate>
        )}
      </div>
      <div className="hsec__row">
        <Link href={camerasHref} className="hsec__btn hsec__btn--cams">
          <CamsIcon />
          Home cameras
        </Link>
        {layoutHref ? (
          <Link href={layoutHref} className="hsec__btn hsec__btn--layout" data-house-3d-link>
            <LayoutIcon />
            3D layout
          </Link>
        ) : null}
      </div>

      {cctv}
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

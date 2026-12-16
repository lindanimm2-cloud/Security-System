'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { DEMO_EQUIPMENT, type DemoEquipment } from '@/lib/nexus-demo/fleet';
import { NxIcon } from './ui';

const EquipmentMap = dynamic(() => import('./EquipmentMap'), { ssr: false, loading: () => <div className="nx-skeleton" style={{ height: '100%' }} /> });

const TYPE_LABEL: Record<DemoEquipment['type'], string> = {
  trailer: 'Trailer',
  generator: 'Generator',
  forklift: 'Forklift',
  'pallet-jack': 'Pallet jack',
  container: 'Container',
  'radio-kit': 'Radio kit',
};

/** Simple warehouse floor plan drawn in SVG (100 x 100 units). */
function FloorPlan({ floor }: { floor: string }) {
  const mezz = /level 1|mezz/i.test(floor);
  const ctrl = /level 2/i.test(floor);
  return (
    <svg viewBox="0 0 100 100" className="nx-floor__svg" aria-hidden>
      <rect x="2" y="2" width="96" height="96" rx="2" className="nx-floor__shell" />
      {ctrl ? (
        <>
          <rect x="6" y="6" width="40" height="40" className="nx-floor__room" />
          <rect x="50" y="6" width="44" height="40" className="nx-floor__room" />
          <rect x="6" y="54" width="60" height="40" className="nx-floor__room" />
          <rect x="70" y="54" width="24" height="40" className="nx-floor__room nx-floor__room--hot" />
          <text x="26" y="28">Ops floor</text>
          <text x="72" y="28">Briefing</text>
          <text x="36" y="76">Comms</text>
          <text x="82" y="76">Armoury</text>
        </>
      ) : mezz ? (
        <>
          <rect x="6" y="6" width="88" height="24" className="nx-floor__room" />
          <rect x="6" y="36" width="56" height="58" className="nx-floor__room nx-floor__room--hot" />
          <rect x="66" y="36" width="28" height="58" className="nx-floor__room" />
          <text x="50" y="20">Offices</text>
          <text x="34" y="66">Parts store</text>
          <text x="80" y="66">QA</text>
        </>
      ) : (
        <>
          <rect x="6" y="6" width="44" height="40" className="nx-floor__room" />
          <rect x="54" y="6" width="40" height="40" className="nx-floor__room nx-floor__room--hot" />
          <rect x="6" y="50" width="34" height="44" className="nx-floor__room" />
          <rect x="44" y="50" width="50" height="44" className="nx-floor__room" />
          {[12, 20, 28, 36].map((y) => (
            <rect key={y} x="10" y={y} width="36" height="3" className="nx-floor__rack" />
          ))}
          {[58, 66, 74, 82].map((x) => (
            <rect key={x} x={x} y="56" width="3" height="32" className="nx-floor__rack" />
          ))}
          <text x="28" y="44">Racking A</text>
          <text x="74" y="28">Receiving bay</text>
          <text x="23" y="74">Cold store</text>
          <text x="70" y="92">Dispatch</text>
        </>
      )}
    </svg>
  );
}

export function EquipmentTracker() {
  const [sel, setSel] = useState<string | null>(DEMO_EQUIPMENT.find((e) => e.indoor)?.id ?? null);
  const [view, setView] = useState<'3d' | '2d'>('3d');
  const [q, setQ] = useState('');
  const selected = DEMO_EQUIPMENT.find((e) => e.id === sel) ?? null;
  const list = useMemo(() => DEMO_EQUIPMENT.filter((e) => `${e.name} ${e.site} ${e.zone ?? ''}`.toLowerCase().includes(q.toLowerCase())), [q]);
  const site = selected?.indoor ? selected.site : DEMO_EQUIPMENT.find((e) => e.indoor)!.site;
  const floors = Array.from(new Set(DEMO_EQUIPMENT.filter((e) => e.site === site && e.indoor).map((e) => e.floor!)));
  const [floorPick, setFloorPick] = useState<string | null>(null);
  const floor = selected?.indoor && selected.site === site && !floorPick ? selected.floor! : floorPick && floors.includes(floorPick) ? floorPick : floors[0];
  const onFloor = DEMO_EQUIPMENT.filter((e) => e.indoor && e.site === site && e.floor === floor);

  return (
    <div className="nx-eq">
      <section className="nx-card nx-eq__list">
        <div className="nx-eq__search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search equipment, site, zone…" aria-label="Search equipment" />
        </div>
        <ul>
          {list.map((e) => (
            <li key={e.id}>
              <button type="button" className={e.id === sel ? 'is-on' : ''} onClick={() => { setSel(e.id); setFloorPick(null); }}>
                <span className={`nx-eq__dot${e.indoor ? ' is-indoor' : ''}`} aria-hidden />
                <span className="nx-eq__main">
                  <b>{e.name}</b>
                  <small>
                    {TYPE_LABEL[e.type]} · {e.indoor ? `${e.floor} · ${e.zone}` : e.site}
                  </small>
                </span>
                <span className="nx-eq__meta">
                  <span className={e.battery < 50 ? 'nx-warn' : ''}>
                    <NxIcon name="battery" size={12} /> {e.battery}%
                  </span>
                  <small>{e.lastSeenMins}m ago</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="nx-eq__stage">
        <section className="nx-card nx-eq__indoor">
          <div className="nx-card__head">
            <div>
              <h2 className="nx-card__title">{site}</h2>
              <p className="nx-card__sub">Indoor positioning · BLE beacons · ±1–3 m</p>
            </div>
            <div className="nx-eq__controls">
              <div className="nx-seg" role="group" aria-label="Floor">
                {floors.map((f) => (
                  <button key={f} type="button" className={f === floor ? 'is-on' : ''} onClick={() => setFloorPick(f)}>
                    {f.replace(' floor', '').replace(' mezzanine', '')}
                  </button>
                ))}
              </div>
              <div className="nx-seg" role="group" aria-label="View">
                {(['3d', '2d'] as const).map((v) => (
                  <button key={v} type="button" className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
                    {v.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={`nx-floor${view === '3d' ? ' is-3d' : ''}`}>
            <div className="nx-floor__plane">
              <FloorPlan floor={floor} />
              {onFloor.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={`nx-floor__pin${e.id === sel ? ' is-on' : ''}`}
                  style={{ left: `${e.fx}%`, top: `${e.fy}%`, ['--acc' as string]: `${e.accuracyM * 9}px` }}
                  onClick={() => setSel(e.id)}
                  aria-label={e.name}
                >
                  <span className="nx-floor__acc" />
                  <span className="nx-floor__dot" />
                  <span className="nx-floor__label">{e.name}</span>
                </button>
              ))}
            </div>
          </div>
          {selected?.indoor ? (
            <div className="nx-eq__detail">
              <b>{selected.name}</b>
              <span>{selected.zone}</span>
              <span>±{selected.accuracyM} m</span>
              <span>Battery {selected.battery}%</span>
              <span>Seen {selected.lastSeenMins} min ago</span>
            </div>
          ) : null}
        </section>
        <section className="nx-card nx-eq__outdoor">
          <div className="nx-card__head">
            <div>
              <h2 className="nx-card__title">Outdoor assets</h2>
              <p className="nx-card__sub">GPS + LTE trackers</p>
            </div>
          </div>
          <div className="nx-eq__map">
            <EquipmentMap items={DEMO_EQUIPMENT.filter((e) => !e.indoor)} selected={selected && !selected.indoor ? selected : null} onSelect={(id) => setSel(id)} />
          </div>
        </section>
      </div>
    </div>
  );
}

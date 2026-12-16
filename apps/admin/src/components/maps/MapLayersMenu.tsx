'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { getSession } from '@/lib/auth';
import { DEFAULT_VISIBILITY, type MarkerVisibility } from './map-types';

/**
 * Map layer definitions — data-driven so new layers (CCTV, response zones, alarm zones…)
 * are one entry here plus a `MarkerVisibility` key the map already renders.
 * Hiding a layer only hides map rendering; tracking, polling and alerts keep running.
 */
export type MapLayerKey = keyof MarkerVisibility;

type LayerDef = { key: MapLayerKey; label: string; desc: string; icon: ReactNode };
type LayerGroup = { id: string; title: string; layers: LayerDef[] };

const I = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

export const MAP_LAYER_GROUPS: LayerGroup[] = [
  {
    id: 'ops',
    title: 'People & operations',
    layers: [
      { key: 'officers', label: 'Officers', desc: 'Live officer locations', icon: I(<><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.9-3 3-4.5 5.5-4.5s4.6 1.5 5.5 4.5" /><path d="M16 5.5a3 3 0 0 1 0 5.5M18.5 19c-.3-1.6-1-2.8-2-3.6" /></>) },
      { key: 'fleet', label: 'Response fleet', desc: 'Company response vehicles', icon: I(<><path d="M3 13.5 5 8.5h10l3 5" /><path d="M3 13.5h18v3.5H3z" /><circle cx="7" cy="17.5" r="1.3" /><circle cx="17" cy="17.5" r="1.3" /></>) },
      { key: 'incidents', label: 'Incidents', desc: 'Active incident markers', icon: I(<><path d="M12 4 21 19.5H3Z" /><path d="M12 10v4" /><path d="M12 17h.01" /></>) },
    ],
  },
  {
    id: 'assets',
    title: 'Assets & infrastructure',
    layers: [
      { key: 'vehicles', label: 'Client vehicles', desc: 'Tracked client vehicles', icon: I(<><path d="M5 11.5 6.3 8a2 2 0 0 1 1.9-1.3h7.6A2 2 0 0 1 17.7 8L19 11.5" /><rect x="3.5" y="11.5" width="17" height="5" rx="1.5" /><path d="M6.5 16.5V18M17.5 16.5V18" /></>) },
      { key: 'properties', label: 'Properties', desc: 'Protected sites & alarm status', icon: I(<><path d="M4 20V10l8-5 8 5v10" /><path d="M9.5 20v-5h5v5" /></>) },
      { key: 'cameras', label: 'CCTV cameras', desc: 'Camera sites · opens the camera dock', icon: I(<><path d="M3 7h12v10H3z" /><path d="m15 11 6-3v8l-6-3" /></>) },
      { key: 'trails', label: 'Trails', desc: 'Recent movement history', icon: I(<><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h5a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h5" /></>) },
    ],
  },
  {
    id: 'clients',
    title: 'Clients',
    layers: [{ key: 'clients', label: 'Clients', desc: 'Client app locations', icon: I(<><circle cx="12" cy="8" r="3.2" /><path d="M5.5 19.5c1.1-3.3 3.4-5 6.5-5s5.4 1.7 6.5 5" /></>) }],
  },
];

const ALL_KEYS = MAP_LAYER_GROUPS.flatMap((g) => g.layers.map((l) => l.key));

function storageKey() {
  const id = getSession('admin')?.user?.id;
  return `4ds-cr-map-layers-v1:${id ?? 'anon'}`;
}

/** Per-operator persisted visibility (localStorage keyed by user id). */
export function useMapLayerVisibility() {
  const [visibility, setState] = useState<MarkerVisibility>(DEFAULT_VISIBILITY);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey());
      if (raw) setState({ ...DEFAULT_VISIBILITY, ...(JSON.parse(raw) as Partial<MarkerVisibility>) });
    } catch {
      /* ignore */
    }
  }, []);
  /** Only explicit operator changes are persisted (never the pre-hydration default). */
  const setVisibility = useCallback((next: MarkerVisibility) => {
    setState(next);
    try {
      localStorage.setItem(storageKey(), JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);
  return [visibility, setVisibility] as const;
}

export function MapLayersMenu({
  visibility,
  onChange,
  triggerClassName = '',
}: {
  visibility: MarkerVisibility;
  onChange: (next: MarkerVisibility) => void;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const active = ALL_KEYS.filter((k) => visibility[k]).length;
  const setAll = (on: boolean) => onChange({ ...visibility, ...Object.fromEntries(ALL_KEYS.map((k) => [k, on])) });

  return (
    <div className="mlayers" ref={ref}>
      <button
        type="button"
        className={triggerClassName}
        aria-label={`Map layers (${active}/${ALL_KEYS.length} on)`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M4 7.5 12 4l8 3.5-8 3.5L4 7.5Z" />
          <path d="M4 12.2 12 15.7l8-3.5" />
          <path d="M4 16.8 12 20.3l8-3.5" />
        </svg>
      </button>
      {open ? (
        <div className="mlayers__panel" role="dialog" aria-label="Map layers">
          <header className="mlayers__head">
            <div>
              <h3>Map Layers</h3>
              <p>Manage visible map information</p>
            </div>
            <span className="mlayers__chip">{active} active</span>
            <button type="button" className="mlayers__x" aria-label="Close map layers" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          {MAP_LAYER_GROUPS.map((g) => (
            <section key={g.id} className="mlayers__group" aria-label={g.title}>
              <h4>
                {g.title}
                <small>
                  {g.layers.filter((l) => visibility[l.key]).length}/{g.layers.length}
                </small>
              </h4>
              {g.layers.map((l) => {
                const on = visibility[l.key];
                return (
                  <label key={l.key} className={`mlayers__row${on ? ' is-on' : ''}`}>
                    <span className="mlayers__ico">{l.icon}</span>
                    <span className="mlayers__txt">
                      <b>{l.label}</b>
                      <small>{l.desc}</small>
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      className="mlayers__switch"
                      checked={on}
                      aria-checked={on}
                      data-layer={l.key}
                      onChange={() => onChange({ ...visibility, [l.key]: !on })}
                    />
                  </label>
                );
              })}
            </section>
          ))}
          <footer className="mlayers__foot">
            <button type="button" onClick={() => setAll(true)} disabled={active === ALL_KEYS.length}>
              Select all
            </button>
            <button type="button" onClick={() => setAll(false)} disabled={active === 0}>
              Clear all
            </button>
            <button type="button" className="mlayers__reset" onClick={() => onChange({ ...DEFAULT_VISIBILITY })}>
              Reset layers
            </button>
          </footer>
          <p className="mlayers__note">Hidden layers keep tracking & alerting.</p>
        </div>
      ) : null}
    </div>
  );
}

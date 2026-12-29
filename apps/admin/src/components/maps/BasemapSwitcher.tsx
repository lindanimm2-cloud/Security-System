'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type BasemapStyle = 'road' | 'sat' | 'hybrid';

const KEY = '4ds-basemap-v1';
const EVT = '4ds-basemap-change';

/** Map / Satellite / Hybrid choice shared by every map and remembered in localStorage. */
export function useBasemapStyle(): [BasemapStyle, (s: BasemapStyle) => void] {
  const [style, setStyle] = useState<BasemapStyle>('road');
  useEffect(() => {
    const read = () => {
      const v = window.localStorage.getItem(KEY);
      if (v === 'road' || v === 'sat' || v === 'hybrid') setStyle(v);
    };
    read();
    window.addEventListener(EVT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(EVT, read);
      window.removeEventListener('storage', read);
    };
  }, []);
  const set = useCallback((s: BasemapStyle) => {
    setStyle(s);
    try {
      window.localStorage.setItem(KEY, s);
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new Event(EVT));
  }, []);
  return [style, set];
}

const OPTIONS: { id: BasemapStyle; label: string; hint: string }[] = [
  { id: 'road', label: 'Map', hint: 'Streets' },
  { id: 'sat', label: 'Satellite', hint: 'Imagery' },
  { id: 'hybrid', label: 'Hybrid', hint: 'Imagery + labels' },
];

function Thumb({ id }: { id: BasemapStyle }) {
  return <span className={`bm-thumb bm-thumb--${id}`} aria-hidden />;
}

/** Dark/light floating layers button with a small menu. */
export function BasemapSwitcher({
  value,
  onChange,
  className = '',
  align = 'right',
  overlays,
}: {
  value: BasemapStyle;
  onChange: (s: BasemapStyle) => void;
  className?: string;
  align?: 'left' | 'right';
  /** Optional show/hide rows under the map styles (portal Live map: Family, Safe zones). */
  overlays?: { id: string; label: string; on: boolean; onToggle: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className={`bm ${className}`} ref={ref}>
      <button
        type="button"
        className="bm__btn"
        aria-label="Map layers"
        data-tour={overlays ? 'layers' : undefined}
        aria-expanded={open}
        title={value === 'road' ? 'Switch to satellite' : 'Change map style'}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 7.5 12 4l8 3.5-8 3.5L4 7.5Z" />
          <path d="M4 12.2 12 15.7l8-3.5" />
          <path d="M4 16.8 12 20.3l8-3.5" />
        </svg>
      </button>
      {open ? (
        <div className={`bm__menu bm__menu--${align}`} role="menu">
          {OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitemradio"
              aria-checked={value === o.id}
              className={`bm__opt ${value === o.id ? 'is-on' : ''}`}
              onClick={() => {
                onChange(o.id);
                setOpen(false);
              }}
            >
              <Thumb id={o.id} />
              <span>
                <b>{o.label}</b>
                <small>{o.hint}</small>
              </span>
            </button>
          ))}
          {overlays && overlays.length ? (
            <div className="bm__overlays" role="group" aria-label="Map overlays">
              {overlays.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={o.on}
                  className={`bm__toggle${o.on ? ' is-on' : ''}`}
                  data-overlay={o.id}
                  onClick={o.onToggle}
                >
                  <span>{o.label}</span>
                  <i className="bm__switch" aria-hidden />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

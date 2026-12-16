'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

const PATHS: Record<string, ReactNode> = {
  whatsapp: (
    <path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.2A8.5 8.5 0 1 1 20.5 11.6zM9 8.5c.2-.5.5-.5.8-.5h.6c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .6l-.6.8c-.1.2-.1.4 0 .5a6.7 6.7 0 0 0 3 2.6c.2.1.4.1.5-.1l.8-.9c.2-.2.4-.2.6-.1l1.8.9c.3.1.4.3.4.5 0 .9-.6 1.8-1.5 2-.9.3-2.5.1-4.6-1.3a10 10 0 0 1-3-3.4C8.4 10.8 8.6 9.4 9 8.5z" />
  ),
  spark: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />,
  send: <path d="M4 12l16-8-6 16-2.5-6.5z" />,
  play: <path d="M7 4.5v15l12-7.5z" />,
  pause: <path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
  mail: <path d="M3 6h18v12H3zM3 7l9 6 9-6" />,
  camera: <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />,
  video: <path d="M3 6h12v12H3zM15 10l6-3v10l-6-3z" />,
  pin: <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  car: <path d="M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16M4 16h16v3H4zM7 19v1.5M17 19v1.5M7.5 13.5h.01M16.5 13.5h.01" />,
  route: <path d="M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6" />,
  fuel: <path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M7 8h6M15 10h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3" />,
  shield: <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />,
  alert: <path d="M12 3l9.5 17h-19zM12 10v4M12 17.5h.01" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  checkCircle: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l3 3 5-6" />,
  compass: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z" />,
  box: <path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9" />,
  layers: <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5" />,
  palette: <path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.7 1.7-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 12h.01M9.5 7.5h.01M14.5 7.5h.01" />,
  clock: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" />,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  battery: <path d="M3 8h16v8H3zM21 11v2M6 11h6v2H6z" />,
  user: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  doc: <path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" />,
};

export type NxIconName = keyof typeof PATHS;

export function NxIcon({ name, size = 16, className }: { name: NxIconName; size?: number; className?: string }) {
  const filled = name === 'play' || name === 'pause' || name === 'send' || name === 'bolt';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}

export function NxBars({ labels, values, unit = '', format }: { labels: string[]; values: number[]; unit?: string; format?: (v: number) => string }) {
  const max = Math.max(...values, 1);
  return (
    <div className="nx-bars" role="img" aria-label="Bar chart">
      {values.map((v, i) => (
        <div className="nx-bars__col" key={labels[i] ?? i}>
          <div className="nx-bars__bar" style={{ height: `${Math.max(2, (v / max) * 100)}%` }}>
            <span>{format ? format(v) : `${Math.round(v)}${unit}`}</span>
          </div>
          <div className="nx-bars__label">{labels[i]}</div>
        </div>
      ))}
    </div>
  );
}

/** Small SVG line/area chart. */
export function NxSpark({
  values,
  height = 120,
  stroke = 'var(--nx-accent)',
  fill = true,
}: {
  values: number[];
  height?: number;
  stroke?: string;
  fill?: boolean;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const w = 100;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 6 - ((v - min) / (max - min || 1)) * (height - 12)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }} aria-hidden>
      {fill ? <path d={`${d} L${w},${height} L0,${height} Z`} fill={stroke} opacity={0.12} /> : null}
      <path d={d} fill="none" stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function useNxToast() {
  const [toast, setToast] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((msg: string) => {
    setToast(msg);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setToast(null), 2800);
  }, []);
  useEffect(() => () => {
    if (t.current) clearTimeout(t.current);
  }, []);
  const node = toast ? (
    <div className="nx-toast" role="status">
      <NxIcon name="checkCircle" /> {toast}
    </div>
  ) : null;
  return { show, node };
}

export function fmtClock(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function relMins(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m ago`;
}

/** Lightweight WhatsApp-style formatting: *bold* and line breaks. */
export function WaText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*)/g);
  return (
    <>
      {parts.map((p, i) => (p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <b key={i}>{p.slice(1, -1)}</b> : <span key={i}>{p}</span>))}
    </>
  );
}

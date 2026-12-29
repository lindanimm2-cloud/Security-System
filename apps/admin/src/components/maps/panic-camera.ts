'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';

type Point = [number, number];

/** Fit emergency markers into the part of the map not covered by headers or sheets. */
export function fitPanicMap(map: L.Map, points: Point[], previous: string | null, force = false): string {
  if (!points.length) return previous ?? '';
  const el = map.getContainer();
  const r = el.getBoundingClientRect();
  const size = map.getSize();
  if (!size.x || !size.y) return previous ?? '';
  const root = el.closest('.portal-live') ?? document;

  let top = 0;
  let bottom = size.y;
  let left = 0;
  let right = size.x;

  const boxes = (selector: string) =>
    Array.from(root.querySelectorAll<HTMLElement>(selector))
      .filter((n) => {
        const b = n.getBoundingClientRect();
        const cs = getComputedStyle(n);
        return b.width > 0 && b.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
      })
      .map((n) => n.getBoundingClientRect());

  for (const b of boxes('.portal-live__top, .fmap-panic-banner, .fmap-dispatch-pill')) {
    if (b.bottom > r.top && b.top < r.top + size.y * 0.5) top = Math.max(top, b.bottom - r.top);
  }
  // The in-app alert banner is portalled outside the map.
  for (const n of Array.from(document.querySelectorAll<HTMLElement>('.alert-banner'))) {
    const b = n.getBoundingClientRect();
    if (b.width > 0 && b.height > 0 && b.bottom > r.top && b.top < r.top + size.y * 0.4) {
      top = Math.max(top, b.bottom - r.top);
    }
  }

  const lower = [
    ...boxes('.cimm-card, .portal-live-sheet, .fmap-sheet, .home-fam__card'),
    ...Array.from(document.querySelectorAll<HTMLElement>('.mobile-bottom-nav'))
      .map((n) => n.getBoundingClientRect())
      .filter((b) => b.width > 0 && b.height > 0),
  ];
  for (const b of lower) {
    if (b.bottom <= r.top || b.top >= r.bottom || b.right <= r.left || b.left >= r.right) continue;
    const overlap = Math.min(b.right, r.right) - Math.max(b.left, r.left);
    if (overlap >= size.x * 0.6) {
      if (b.top > r.top + size.y * 0.2) bottom = Math.min(bottom, b.top - r.top);
    } else if (b.left + b.width / 2 > r.left + size.x / 2) {
      right = Math.min(right, b.left - r.left);
    } else {
      left = Math.max(left, b.right - r.left);
    }
  }

  // Leave room for the pins themselves and the labels beneath them.
  top += 30;
  bottom -= 48;
  const side = Math.min(85, Math.max(40, (right - left) * 0.2));
  left += side;
  right -= side;

  if (bottom - top < 50) {
    // Extremely tall sheets: keep a narrow band rather than failing to position the map.
    const mid = Math.max(30, Math.min(size.y - 30, (top + bottom) / 2));
    top = mid - 25;
    bottom = mid + 25;
  }
  if (right - left < 40) {
    left = size.x / 2 - 20;
    right = size.x / 2 + 20;
  }

  const signature = JSON.stringify([
    points.map(([a, b]) => [Number(a.toFixed(6)), Number(b.toFixed(6))]),
    [top, bottom, left, right, size.x, size.y].map((v) => Math.round(v / 4)),
  ]);
  if (!force && signature === previous) return signature;

  const bounds = L.latLngBounds(points.map(([a, b]) => L.latLng(a, b)));
  let zoom = Math.max(0, map.getMinZoom());
  for (let z = 16; z >= Math.max(0, map.getMinZoom()); z--) {
    const a = map.project(bounds.getNorthWest(), z);
    const b = map.project(bounds.getSouthEast(), z);
    if (Math.abs(b.x - a.x) <= right - left && Math.abs(b.y - a.y) <= bottom - top) {
      zoom = z;
      break;
    }
  }
  zoom = Math.min(zoom, map.getMaxZoom());
  const projected = map.project(bounds.getNorthWest(), zoom)
    .add(map.project(bounds.getSouthEast(), zoom))
    .divideBy(2);
  const offset = L.point(size.x / 2 - (left + right) / 2, size.y / 2 - (top + bottom) / 2);
  map.stop();
  map.setView(map.unproject(projected.add(offset), zoom), zoom, { animate: false });
  return signature;
}

/** Keeps active-panic markers visible as they move and as the panic sheet appears or resizes. */
export function PanicCamera({ active, points, resetKey = '' }: { active: boolean; points: Point[]; resetKey?: string }) {
  const map = useMap();
  const latest = useRef(points);
  latest.current = points;
  const serialized = JSON.stringify(points);

  const signature = useRef<string | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (!active) return;
    signature.current = null;
    dragged.current = false;
    const onDrag = () => {
      dragged.current = true;
    };
    map.on('dragstart', onDrag);
    const update = () => {
      if (dragged.current) return;
      signature.current = fitPanicMap(map, latest.current, signature.current);
    };
    update();
    const timer = window.setTimeout(update, 350);
    const interval = window.setInterval(update, 700);
    return () => {
      map.off('dragstart', onDrag);
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [map, active, resetKey]);

  useEffect(() => {
    if (!active || dragged.current) return;
    signature.current = fitPanicMap(map, latest.current, signature.current);
  }, [map, active, serialized]);

  return null;
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** Distinct red pulsing phone marker for the client during an emergency. */
export function panicPhoneIcon(shift = 0): L.DivIcon {
  return L.divIcon({
    className: 'fmap-pin-wrap',
    html: `<span class="fmap-panic" data-panic-phone><i class="fmap-panic__pulse"></i><b><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18h2"/></svg></b><em>${esc('Your phone')}</em></span>`,
    iconSize: [48, 60],
    iconAnchor: [24 - shift, 20],
  });
}

/** Move a marker visually sideways when two emergency pins are at (almost) the same place. */
export function shiftIcon(icon: L.DivIcon, shift: number): L.DivIcon {
  if (!shift) return icon;
  const a = icon.options.iconAnchor;
  if (a) {
    const p = L.point(a);
    icon.options.iconAnchor = [p.x - shift, p.y];
  }
  return icon;
}

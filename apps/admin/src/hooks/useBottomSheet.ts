'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

export type SheetSnap = 'peek' | 'compact' | 'full';
const ORDER: SheetSnap[] = ['peek', 'compact', 'full'];

/**
 * Draggable bottom-sheet behaviour for the floating map cards.
 * Snap points come from markers inside the sheet:
 *   [data-sheet-peek]  → peek ends after this element (one slim row)
 *   [data-sheet-full]  → compact ends before this element (full shows everything)
 * Touch + mouse drag with flick velocity, tap the handle to toggle,
 * ArrowUp/ArrowDown/Enter on the handle for keyboard users.
 */
export function useBottomSheet<T extends HTMLElement>(resetKey?: unknown, initial: SheetSnap = 'compact') {
  const ref = useRef<T | null>(null);
  const [snap, setSnap] = useState<SheetSnap>(initial);
  const heights = useRef<Record<SheetSnap, number>>({ peek: 64, compact: 240, full: 480 });
  const drag = useRef<{ y: number; h: number; t: number; moved: boolean; id: number } | null>(null);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top - el.scrollTop;
    const cs = getComputedStyle(el);
    const padB = parseFloat(cs.paddingBottom) || 10;
    const peekEl = el.querySelector<HTMLElement>('[data-sheet-peek]');
    const fullEl = el.querySelector<HTMLElement>('[data-sheet-full]');
    const maxH = Math.round(window.innerHeight * 0.78);
    const full = Math.min(el.scrollHeight, maxH);
    const peek = peekEl ? Math.round(peekEl.getBoundingClientRect().bottom - top + padB) : 64;
    const compact = fullEl ? Math.round(fullEl.getBoundingClientRect().top - top + 2) : full;
    heights.current = { peek: Math.min(peek, full), compact: Math.max(Math.min(compact, full), peek), full };
  }, []);

  const apply = useCallback((s: SheetSnap, animate = true) => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.style.transition = animate ? '' : 'none';
    el.style.maxHeight = `${heights.current[s]}px`;
    el.dataset.snap = s;
  }, [measure]);

  // re-measure whenever the content or selection changes
  useLayoutEffect(() => {
    apply(snap, false);
  }, [apply, snap, resetKey]);

  useEffect(() => {
    setSnap(initial);
  }, [resetKey, initial]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!drag.current) apply(snap, false);
    });
    Array.from(el.children).forEach((c) => ro.observe(c));
    const onResize = () => apply(snap, false);
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [apply, snap, resetKey]);

  const step = useCallback((dir: 1 | -1) => {
    setSnap((s) => ORDER[Math.max(0, Math.min(2, ORDER.indexOf(s) + dir))]);
  }, []);

  const onPointerDown = useCallback((e: PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('a, button:not([data-sheet-handle]), input, select, textarea, summary')) return;
    const el = ref.current;
    if (!el) return;
    measure();
    drag.current = { y: e.clientY, h: el.getBoundingClientRect().height, t: performance.now(), moved: false, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    el.style.transition = 'none';
  }, [measure]);

  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 4) d.moved = true;
    const { peek, full } = heights.current;
    const h = Math.max(peek - 16, Math.min(full + 16, d.h - dy));
    el.style.maxHeight = `${h}px`;
  }, []);

  const onPointerUp = useCallback((e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const el = ref.current;
    drag.current = null;
    if (!d || !el) return;
    el.style.transition = '';
    const dy = e.clientY - d.y;
    if (!d.moved) {
      // tap: toggle compact ↔ full (peek opens to compact)
      setSnap((s) => (s === 'full' ? 'compact' : s === 'peek' ? 'compact' : 'full'));
      return;
    }
    const v = dy / Math.max(1, performance.now() - d.t); // px/ms, + = down
    const cur = d.h - dy;
    let next: SheetSnap;
    if (v < -0.45) next = cur > heights.current.compact + 8 ? 'full' : 'compact';
    else if (v > 0.45) next = cur < heights.current.compact - 8 ? 'peek' : 'compact';
    else
      next = ORDER.reduce((best, s) =>
        Math.abs(heights.current[s] - cur) < Math.abs(heights.current[best] - cur) ? s : best,
      'compact' as SheetSnap);
    // React state may equal the old value; force re-apply
    apply(next);
    setSnap(next);
  }, [apply]);

  const onKeyDown = useCallback((e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSnap((s) => (s === 'full' ? 'compact' : s === 'peek' ? 'compact' : 'full'));
    }
  }, [step]);

  /** Spread on the sheet's drag area (handle + header). */
  const dragProps = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
  /** Spread on the handle <button>. */
  const handleProps = {
    'data-sheet-handle': true,
    type: 'button' as const,
    'aria-label': snap === 'full' ? 'Collapse details' : 'Expand details',
    'aria-expanded': snap === 'full',
    onKeyDown,
  };
  return { ref, snap, setSnap, dragProps, handleProps };
}

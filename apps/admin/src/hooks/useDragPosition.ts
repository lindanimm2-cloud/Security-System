'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';

type Pos = { x: number; y: number };

/**
 * Drag a floating panel by a handle. The offset is applied with the CSS `translate`
 * property (composes with any existing transform), clamped so the panel stays inside its
 * positioned container, remembered in localStorage, and reset by double-clicking the handle.
 */
export function useDragPosition<T extends HTMLElement>(storageKey: string) {
  const ref = useRef<T | null>(null);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const drag = useRef<{ sx: number; sy: number; x0: number; y0: number; min: Pos; max: Pos } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setPos(JSON.parse(raw) as Pos);
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  const save = (p: Pos) => {
    try {
      if (p.x === 0 && p.y === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(p));
    } catch {
      /* ignore */
    }
  };

  const onPointerDown = useCallback(
    (e: RPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, a, input, select, textarea, [role="tab"]')) return;
      const el = ref.current;
      const box = (el?.offsetParent as HTMLElement | null) ?? document.body;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const c = box.getBoundingClientRect();
      const top = Math.max(c.top, 0);
      const bottom = Math.min(c.bottom, window.innerHeight);
      drag.current = {
        sx: e.clientX,
        sy: e.clientY,
        x0: pos.x,
        y0: pos.y,
        min: { x: pos.x + (c.left - r.left), y: pos.y + (top - r.top) },
        max: { x: pos.x + (c.right - r.right), y: pos.y + (bottom - r.bottom) },
      };
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    [pos],
  );
  const onPointerMove = useCallback((e: RPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
    setPos({ x: clamp(d.x0 + e.clientX - d.sx, d.min.x, d.max.x), y: clamp(d.y0 + e.clientY - d.sy, d.min.y, d.max.y) });
  }, []);
  const end = useCallback(() => {
    if (!drag.current) return;
    drag.current = null;
    setPos((p) => {
      save(p);
      return p;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);
  const reset = useCallback(() => {
    setPos({ x: 0, y: 0 });
    save({ x: 0, y: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  return {
    ref,
    style: { translate: `${pos.x}px ${pos.y}px` },
    moved: pos.x !== 0 || pos.y !== 0,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onPointerCancel: end,
      onDoubleClick: reset,
      title: 'Drag to move · double-click to reset',
    },
    reset,
  };
}

/**
 * Shared press tracking for hold-to-confirm buttons (SOS types, immobiliser, HoldToActivate).
 *
 * Mobile browsers can fire pointercancel / lostpointercapture while a finger is still held
 * (long-press text selection, callout, gesture arbitration). Those must not abort the hold:
 * while the finger is down we follow the touch itself, and only a real release (pointerup /
 * touchend) or the finger sliding off the button ends it.
 */

type PressEl = HTMLElement & { setPointerCapture?: (id: number) => void };

export type HoldPress = {
  down: (e: React.PointerEvent<HTMLElement>) => void;
  up: (e: React.PointerEvent<HTMLElement>) => void;
  cancel: (e: React.PointerEvent<HTMLElement>) => void;
  lost: (e: React.PointerEvent<HTMLElement>) => void;
  leave: (e: React.PointerEvent<HTMLElement>) => void;
};

export function createHoldPress(opts: {
  begin: () => void;
  /** cancelled=true when the press ended without a normal release on the button */
  finish: (cancelled: boolean) => void;
  isActive: () => boolean;
}): HoldPress {
  let pointerId: number | null = null;
  let touchSeen = false;
  let detach: (() => void) | null = null;
  let el: PressEl | null = null;

  const cleanup = () => {
    detach?.();
    detach = null;
    pointerId = null;
    touchSeen = false;
  };
  const finish = (cancelled: boolean) => {
    cleanup();
    opts.finish(cancelled);
  };

  const watch = () => {
    const onTouchEnd = () => {
      // Let the matching pointerup (if any) run first.
      setTimeout(() => {
        if (opts.isActive() && detach) finish(false);
      }, 0);
    };
    const onTouchCancel = () => {
      // Long-press selection / callout: ignore, the hold keeps running until the finger lifts.
    };
    const onPointerUpWin = (ev: PointerEvent) => {
      if (pointerId != null && ev.pointerId !== pointerId) return;
      if (opts.isActive()) finish(false);
    };
    const onMove = (ev: PointerEvent) => {
      if (!el || (pointerId != null && ev.pointerId !== pointerId)) return;
      const r = el.getBoundingClientRect();
      const pad = 24;
      const off = ev.clientX < r.left - pad || ev.clientX > r.right + pad || ev.clientY < r.top - pad || ev.clientY > r.bottom + pad;
      if (off && opts.isActive()) finish(true);
    };
    window.addEventListener('touchend', onTouchEnd, true);
    window.addEventListener('touchcancel', onTouchCancel, true);
    window.addEventListener('pointerup', onPointerUpWin, true);
    window.addEventListener('pointermove', onMove, true);
    detach = () => {
      window.removeEventListener('touchend', onTouchEnd, true);
      window.removeEventListener('touchcancel', onTouchCancel, true);
      window.removeEventListener('pointerup', onPointerUpWin, true);
      window.removeEventListener('pointermove', onMove, true);
    };
  };

  return {
    down: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      el = e.currentTarget as PressEl;
      pointerId = e.pointerId;
      touchSeen = e.pointerType !== 'mouse';
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        /* capture is best-effort */
      }
      try {
        window.getSelection?.()?.removeAllRanges();
      } catch {
        /* ignore */
      }
      detach?.();
      detach = null;
      opts.begin();
      watch();
    },
    up: (e) => {
      if (pointerId != null && e.pointerId !== pointerId) return;
      if (opts.isActive() || detach) finish(false);
    },
    cancel: () => {
      // Touch pointers: a cancel while the finger is down is the browser's long-press handling; keep holding.
      if (touchSeen) return;
      if (opts.isActive()) finish(true);
    },
    lost: () => {
      if (touchSeen) return;
      if (opts.isActive()) finish(true);
    },
    leave: (e) => {
      if (e.pointerType !== 'mouse') return; // touch: handled by pointermove bounds while captured
      if (opts.isActive()) finish(true);
    },
  };
}

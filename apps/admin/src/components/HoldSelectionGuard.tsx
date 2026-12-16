'use client';

import { useEffect } from 'react';

/** Hold-to-confirm controls and the tab bar: a long press must not select text or open the iOS callout. */
const HOLD_SELECTOR = [
  '.sos-orb',
  '.portal-sos-inline',
  '.sos-radial button',
  '.sos-radial__opt',
  '.hold-activate',
  '.cimm-hold',
  '.cimm-immob',
  '.cimm-release',
  '.hsec__mode--disarm',
  '.hsec__btn--gate',
  '.hsec__btn--panic',
  '.panic-neu__knob',
  '.panic-orbit-btn',
  '.panic-orb',
  '[data-hold]',
  '.mobile-bottom-nav',
].join(', ');

const BODY_CLASS = 'hold-select-lock';
const HOLD_CONTROLS = HOLD_SELECTOR.split(', ').filter((x) => x !== '.mobile-bottom-nav').join(', ');

export function HoldSelectionGuard() {
  useEffect(() => {
    const target = (e: Event) => {
      const t = e.target as Element | null;
      return t && typeof t.closest === 'function' ? t.closest(HOLD_SELECTOR) : null;
    };
    const lock = (e: Event) => {
      if (target(e)) document.body.classList.add(BODY_CLASS);
    };
    const unlock = () => {
      document.body.classList.remove(BODY_CLASS);
      const sel = window.getSelection?.();
      if (sel && sel.rangeCount && !sel.isCollapsed) sel.removeAllRanges();
    };
    const noMenu = (e: Event) => {
      if (target(e)) e.preventDefault();
    };
    const noSelect = (e: Event) => {
      if (document.body.classList.contains(BODY_CLASS) || target(e)) e.preventDefault();
    };
    document.addEventListener('pointerdown', lock, true);
    // Non-passive so a hold button's touch can't start text selection / the long-press callout.
    const lockTouch = (e: TouchEvent) => {
      if (!target(e)) return;
      document.body.classList.add(BODY_CLASS);
      const t = e.target as Element;
      // Hold controls only (not tab-bar links): stop the default long-press behaviour.
      // Tap-only buttons in the received-panic fan (types, Call, I'm safe) need their touch to
      // produce a click, so don't cancel their touchstart. They stay non-selectable via CSS.
      const tapOnly = t.closest('.sos-fan__opt, .sos-fan__chip');
      if (!tapOnly && e.cancelable && t.closest(HOLD_CONTROLS) && !t.closest('a')) e.preventDefault();
    };
    document.addEventListener('touchstart', lockTouch, { capture: true, passive: false });
    document.addEventListener('pointerup', unlock, true);
    document.addEventListener('pointercancel', unlock, true);
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('touchcancel', unlock, true);
    window.addEventListener('blur', unlock);
    document.addEventListener('contextmenu', noMenu, true);
    document.addEventListener('selectstart', noSelect, true);
    return () => {
      document.removeEventListener('pointerdown', lock, true);
      document.removeEventListener('touchstart', lockTouch, true);
      document.removeEventListener('pointerup', unlock, true);
      document.removeEventListener('pointercancel', unlock, true);
      document.removeEventListener('touchend', unlock, true);
      document.removeEventListener('touchcancel', unlock, true);
      window.removeEventListener('blur', unlock);
      document.removeEventListener('contextmenu', noMenu, true);
      document.removeEventListener('selectstart', noSelect, true);
    };
  }, []);
  return null;
}

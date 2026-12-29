'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getSession } from '@/lib/auth';
import { TUTORIAL_EVENT, markTutorialSeen, prepareTutorial, tutorialSeen } from '@/lib/client-tutorial';

type Step = { targets: string[]; title: string; text: string; settingsMenu?: boolean };

const STEPS: Step[] = [
  {
    targets: ['map-overview'],
    title: 'Live map overview',
    text: 'This bar shows your vehicle, home, family and safe zones at a glance. Tap a vehicle or home to open its details.',
  },
  {
    targets: ['live-sync'],
    title: 'Live sync',
    text: 'Shows when your map and device information are up to date. It briefly changes to “Syncing…” whenever it refreshes.',
  },
  {
    targets: ['layers'],
    title: 'Map layers',
    text: 'Change the map style and show or hide your family members and green safe zones.',
  },
  {
    targets: ['home-pin', 'home'],
    title: 'Your home',
    text: 'Tap Home to arm or disarm the alarm, open the gate or watch live cameras. People and vehicles at home are listed in its label.',
  },
  {
    targets: ['vehicle-pin', 'vehicle'],
    title: 'Your vehicle',
    text: 'Open your vehicle to see its location, speed and history, and use Command to control it, including immobilising it. It turns red during a panic.',
  },
  {
    targets: ['sos'],
    title: 'SOS panic button',
    text: 'Use SOS in an emergency to alert the control room and share your location. Hold it to send a panic alert immediately.',
  },
  {
    targets: ['alerts'],
    title: 'Alerts',
    text: 'Open this bell to see recent security alerts and notifications.',
  },
  {
    targets: ['chat'],
    title: 'Chat',
    text: 'Message the control room, your family or a group, share photos or your location, or start a call.',
  },
  {
    targets: ['nav-live'],
    title: 'Home',
    text: 'Return to your live map from any page.',
  },
  {
    targets: ['nav-cameras'],
    title: 'Cameras',
    text: 'Watch live camera feeds from your home and vehicles.',
  },
  {
    targets: ['nav-incidents'],
    title: 'History',
    text: 'Review past incidents, alerts and responses.',
  },
  {
    targets: ['nav-more'],
    title: 'More menu',
    text: 'Find family tracking, safe zones, service requests, documents, your profile and settings here.',
  },
  {
    targets: ['settings'],
    title: 'Settings',
    text: 'Manage your account, crash detection, emergency triggers and notifications. You can replay this tour from Settings at any time.',
    settingsMenu: true,
  },
];

const SKIP_PATHS = /^\/portal\/(login|register|set-password|welcome)(\/|$)/;

type Box = { top: number; left: number; right: number; bottom: number };
type Placement = 'above' | 'below' | 'left' | 'right';
type Geometry = {
  hole: Box;
  top: number;
  left: number;
  width: number;
  placement: Placement;
  arrow: number;
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

function hasSize(r: DOMRect) {
  return r.width > 1 && r.height > 1;
}

function boundsOf(el: HTMLElement): Box | null {
  if (el.matches('.mt')) {
    const parts = Array.from(el.querySelectorAll<HTMLElement>(':scope > .mt__tile, :scope > .mt__label'))
      .map((p) => p.getBoundingClientRect())
      .filter(hasSize);
    if (parts.length) {
      return {
        top: Math.min(...parts.map((r) => r.top)),
        left: Math.min(...parts.map((r) => r.left)),
        right: Math.max(...parts.map((r) => r.right)),
        bottom: Math.max(...parts.map((r) => r.bottom)),
      };
    }
  }
  const r = el.getBoundingClientRect();
  return hasSize(r) ? { top: r.top, left: r.left, right: r.right, bottom: r.bottom } : null;
}

function isRendered(el: HTMLElement) {
  if (!el.isConnected) return false;
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const cs = window.getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || cs.opacity === '0') return false;
  }
  return true;
}

function inViewport(b: Box) {
  const w = Math.min(b.right, window.innerWidth) - Math.max(b.left, 0);
  const h = Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 0);
  return w >= Math.min(8, b.right - b.left) && h >= Math.min(8, b.bottom - b.top) && w > 0 && h > 0;
}

function clippedByParent(el: HTMLElement, b: Box) {
  const map = el.closest('.leaflet-container');
  if (map) {
    const r = map.getBoundingClientRect();
    return b.bottom <= r.top || b.top >= r.bottom || b.right <= r.left || b.left >= r.right;
  }
  // Only nested scrolling lists (such as the More menu) hide otherwise rendered entries.
  if (window.getComputedStyle(el).position === 'fixed') return false;
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const cs = window.getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowY)) {
      const r = n.getBoundingClientRect();
      const cy = (b.top + b.bottom) / 2;
      if (cy < r.top || cy > r.bottom) return true;
    }
    // Fixed elements are not clipped by ancestors further up.
    if (cs.position === 'fixed') return false;
  }
  return false;
}

function scrollsVertically(el: HTMLElement) {
  if (el.closest('.leaflet-container')) return false;
  for (let n = el.parentElement; n; n = n.parentElement) {
    const cs = window.getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) return true;
  }
  return document.documentElement.scrollHeight > window.innerHeight + 1;
}

function findTarget(step: Step, allowScroll = false): HTMLElement | null {
  for (const key of step.targets) {
    const els = Array.from(document.querySelectorAll<HTMLElement>(`.shell--portal [data-tour="${key}"]`));
    for (const el of els) {
      const b = boundsOf(el);
      if (!b || !isRendered(el)) continue;
      if (inViewport(b) && !clippedByParent(el, b)) return el;
      if (allowScroll && scrollsVertically(el)) {
        const r = el.getBoundingClientRect();
        // Ignore side drawers that are translated completely off to the left or right.
        if (r.right > 0 && r.left < window.innerWidth) return el;
      }
    }
  }
  return null;
}

function settingsReachable() {
  return Array.from(document.querySelectorAll<HTMLElement>('.shell--portal [data-tour="nav-more"]')).some((el) => {
    const b = boundsOf(el);
    return Boolean(b && isRendered(el) && inViewport(b));
  });
}

/** Feature-anchored client walkthrough: auto-opens once on first sign-in; replayable from Settings. */
export function ClientTutorial() {
  const rawPathname = usePathname() ?? '';
  const pathname = rawPathname.replace(/^\/owner\/p\//, '/portal/');
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<number[]>([]);
  const [cursor, setCursor] = useState<{ pos: number; dir: 1 | -1 }>({ pos: 0, dir: 1 });
  const [geo, setGeo] = useState<Geometry | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const safeRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  openRef.current = open;

  const clearPending = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const cleanUrl = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('tutorial') === '1') {
        url.searchParams.delete('tutorial');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const close = useCallback(() => {
    clearPending();
    markTutorialSeen(getSession('client')?.user?.id ?? null);
    prepareTutorial({ active: false, settingsMenu: false });
    openRef.current = false;
    setOpen(false);
    setGeo(null);
    cleanUrl();
    const prev = previousFocus.current;
    previousFocus.current = null;
    if (prev && prev.isConnected) prev.focus({ preventScroll: true });
  }, [cleanUrl, clearPending]);

  const livePath = rawPathname === '/owner/live' || rawPathname.startsWith('/owner/p/') ? '/owner/live' : '/portal/live';
  const onLive = pathname === '/portal/live' || pathname === '/owner/live';

  const begin = useCallback(() => {
    clearPending();
    const started = Date.now();
    let reset = false;

    const attempt = () => {
      timerRef.current = null;
      const elapsed = Date.now() - started;
      const mapReady = !onLive || Boolean(
        document.querySelector('.shell--portal .portal-live .leaflet-container') &&
        document.querySelector('.shell--portal [data-tour="home-pin"], .shell--portal [data-tour="vehicle-pin"], .shell--portal [data-tour="vehicle"]'),
      );
      const sosReady = !onLive || Boolean(document.querySelector('.shell--portal [data-tour="sos"]'));
      if ((!mapReady || !sosReady) && elapsed < 4000) {
        timerRef.current = window.setTimeout(attempt, 150);
        return;
      }
      if (!reset) {
        reset = true;
        prepareTutorial({ active: true, settingsMenu: false });
        timerRef.current = window.setTimeout(attempt, 150);
        return;
      }
      const list = STEPS.map((s, i) => ({ s, i }))
        .filter(({ s }) => Boolean(findTarget(s, s.settingsMenu)) || Boolean(s.settingsMenu && settingsReachable()))
        .map(({ i }) => i);
      if (!list.length) {
        cleanUrl();
        return;
      }
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Mark as soon as it opens so it never auto-opens again, even if closed abruptly.
      markTutorialSeen(getSession('client')?.user?.id ?? null);
      setAvailable(list);
      setCursor({ pos: 0, dir: 1 });
      setGeo(null);
      openRef.current = true;
      setOpen(true);
    };
    timerRef.current = window.setTimeout(attempt, 250);
  }, [cleanUrl, clearPending, onLive]);

  const launch = useCallback(() => {
    if (!onLive) {
      router.push(`${livePath}?tutorial=1`);
      return;
    }
    begin();
  }, [begin, livePath, onLive, router]);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (SKIP_PATHS.test(pathname)) return;
    if (!getSession('client')) return;
    const userId = getSession('client')?.user?.id ?? null;
    let wantsReplay = false;
    try {
      wantsReplay = new URLSearchParams(window.location.search).get('tutorial') === '1';
    } catch {
      /* ignore */
    }
    if (wantsReplay) {
      begin();
    } else if (!tutorialSeen(userId)) {
      launch();
    }
    return () => {
      clearPending();
    };
    // Only re-run on route changes; the callbacks follow the current route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    const onStart = () => launch();
    window.addEventListener(TUTORIAL_EVENT, onStart);
    return () => window.removeEventListener(TUTORIAL_EVENT, onStart);
  }, [launch]);

  useEffect(() => {
    return () => {
      if (openRef.current) prepareTutorial({ active: false, settingsMenu: false });
    };
  }, []);

  const stepIndex = available[cursor.pos];
  const step = stepIndex != null ? STEPS[stepIndex] : null;

  const move = useCallback(
    (dir: 1 | -1) => {
      setCursor((c) => {
        const next = c.pos + dir;
        if (next < 0) return c;
        return { pos: next, dir };
      });
    },
    [],
  );

  const measure = useCallback(() => {
    if (!step) return;
    const el = findTarget(step, Boolean(step.settingsMenu));
    const bubble = bubbleRef.current;
    if (!el || !bubble) return;
    const b = boundsOf(el);
    if (!b) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cs = safeRef.current ? window.getComputedStyle(safeRef.current) : null;
    const safeTop = cs ? parseFloat(cs.paddingTop) || 0 : 0;
    const safeBottom = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
    const safeLeft = cs ? parseFloat(cs.paddingLeft) || 0 : 0;
    const safeRight = cs ? parseFloat(cs.paddingRight) || 0 : 0;
    const minX = safeLeft + 12;
    const maxX = vw - safeRight - 12;
    const minY = safeTop + 12;
    const maxY = vh - safeBottom - 12;

    const pad = 6;
    const hole: Box = {
      top: Math.max(2, b.top - pad),
      left: Math.max(2, b.left - pad),
      right: Math.min(vw - 2, b.right + pad),
      bottom: Math.min(vh - 2, b.bottom + pad),
    };
    const width = Math.min(320, maxX - minX);
    const height = Math.min(bubble.offsetHeight || 190, maxY - minY);
    const gap = 12;
    const cx = (hole.left + hole.right) / 2;
    const cy = (hole.top + hole.bottom) / 2;
    const below = maxY - (hole.bottom + gap);
    const above = hole.top - gap - minY;
    const right = maxX - (hole.right + gap);
    const left = hole.left - gap - minX;

    let placement: Placement;
    if (cy > vh / 2 && above >= height) placement = 'above';
    else if (below >= height) placement = 'below';
    else if (above >= height) placement = 'above';
    else if (right >= width) placement = 'right';
    else if (left >= width) placement = 'left';
    else placement = below >= above ? 'below' : 'above';

    let top: number;
    let x: number;
    if (placement === 'below' || placement === 'above') {
      top = placement === 'below' ? hole.bottom + gap : hole.top - gap - height;
      x = cx - width / 2;
    } else {
      x = placement === 'right' ? hole.right + gap : hole.left - gap - width;
      top = cy - height / 2;
    }
    top = clamp(top, minY, maxY - height);
    x = clamp(x, minX, maxX - width);
    const arrow =
      placement === 'above' || placement === 'below'
        ? clamp(cx - x, 18, width - 18)
        : clamp(cy - top, 18, height - 18);

    const round = (n: number) => Math.round(n * 10) / 10;
    const next: Geometry = {
      hole: { top: round(hole.top), left: round(hole.left), right: round(hole.right), bottom: round(hole.bottom) },
      top: round(top),
      left: round(x),
      width: round(width),
      placement,
      arrow: round(arrow),
    };
    setGeo((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [step]);

  // Activate the current step, skipping elements that are no longer available.
  useLayoutEffect(() => {
    if (!open || !available.length) return;
    if (!step) {
      close();
      return;
    }
    const settings = Boolean(step.settingsMenu);
    const current = findTarget(step, true);
    const needsMenu = settings && (!current || Boolean(current.closest('.portal-rail__more')));
    prepareTutorial({ active: false, settingsMenu: needsMenu });

    let cancelled = false;
    let tries = 0;
    let timer: number | null = null;
    let interval: number | null = null;
    let frame = 0;

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!cancelled) measure();
      });
    };

    const activate = () => {
      if (cancelled) return;
      let el = findTarget(step, true);
      if (!el && needsMenu && tries < 8) {
        tries += 1;
        timer = window.setTimeout(activate, 100);
        return;
      }
      if (!el) {
        const dir = cursor.dir;
        const nextPos = cursor.pos + dir;
        if (nextPos >= 0 && nextPos < available.length) {
          setCursor({ pos: nextPos, dir });
        } else if (dir === 1) {
          close();
        } else {
          setCursor({ pos: cursor.pos + 1, dir: 1 });
        }
        return;
      }
      const b = boundsOf(el);
      if (b && !el.closest('.leaflet-container') && (clippedByParent(el, b) || b.top < 0 || b.bottom > window.innerHeight)) {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
        el = findTarget(step, true) ?? el;
      }
      measure();
      nextRef.current?.focus({ preventScroll: true });
      window.addEventListener('resize', schedule);
      window.addEventListener('scroll', schedule, true);
      window.visualViewport?.addEventListener('resize', schedule);
      window.visualViewport?.addEventListener('scroll', schedule);
      // Follow map pans, moving vehicles and menu transitions.
      interval = window.setInterval(() => {
        if (cancelled) return;
        schedule();
      }, 200);
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(schedule);
        ro.observe(el);
        if (bubbleRef.current) ro.observe(bubbleRef.current);
      }
    };
    let ro: ResizeObserver | null = null;
    activate();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      if (interval) window.clearInterval(interval);
      cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('scroll', schedule);
    };
  }, [open, available, cursor, step, measure, close]);

  const last = cursor.pos === available.length - 1;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (last) close();
        else move(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        move(-1);
      } else if (e.key === 'Tab' && bubbleRef.current) {
        const items = Array.from(bubbleRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        if (!items.length) return;
        const first = items[0];
        const end = items[items.length - 1];
        if (!bubbleRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          end.focus();
        } else if (!e.shiftKey && document.activeElement === end) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, close, last, move]);

  // Prevent the page underneath from scrolling while the tour is open.
  useEffect(() => {
    if (!open) return;
    const root = bubbleRef.current?.parentElement;
    if (!root) return;
    const block = (e: Event) => {
      if (bubbleRef.current && e.target instanceof Node && bubbleRef.current.contains(e.target)) return;
      e.preventDefault();
    };
    root.addEventListener('wheel', block, { passive: false });
    root.addEventListener('touchmove', block, { passive: false });
    return () => {
      root.removeEventListener('wheel', block);
      root.removeEventListener('touchmove', block);
    };
  }, [open, mounted]);

  if (!mounted || !open || !step) return null;

  const arrowStyle =
    geo?.placement === 'left' || geo?.placement === 'right'
      ? { top: geo.arrow }
      : { left: geo?.arrow ?? 0 };

  return createPortal(
    <div className="coach" role="dialog" aria-modal="true" aria-labelledby="coach-title" aria-describedby="coach-text" data-client-tutorial>
      <div ref={safeRef} className="coach__safe" aria-hidden />
      {geo ? (
        <div
          className="coach__spot"
          aria-hidden
          style={{
            top: geo.hole.top,
            left: geo.hole.left,
            width: Math.max(0, geo.hole.right - geo.hole.left),
            height: Math.max(0, geo.hole.bottom - geo.hole.top),
          }}
        />
      ) : (
        <div className="coach__dim" aria-hidden />
      )}
      <div
        ref={bubbleRef}
        className={`coach__bubble coach__bubble--${geo?.placement ?? 'below'}`}
        style={{
          top: geo?.top ?? 0,
          left: geo?.left ?? 0,
          width: geo?.width ?? Math.min(320, window.innerWidth - 24),
          visibility: geo ? 'visible' : 'hidden',
        }}
      >
        <span className="coach__arrow" style={arrowStyle} aria-hidden />
        <div className="coach__top">
          <span className="coach__count">{cursor.pos + 1} of {available.length}</span>
          <button type="button" className="coach__skip" onClick={close} data-tutorial-skip>
            Skip
          </button>
        </div>
        <div aria-live="polite">
          <h2 id="coach-title" className="coach__title">{step.title}</h2>
          <p id="coach-text" className="coach__text">{step.text}</p>
        </div>
        <div className="coach__dots" aria-hidden>
          {available.map((id, i) => (
            <i key={id} className={i === cursor.pos ? 'is-active' : i < cursor.pos ? 'is-done' : ''} />
          ))}
        </div>
        <div className="coach__actions">
          <button type="button" className="coach__btn" onClick={() => move(-1)} disabled={cursor.pos === 0} data-tutorial-back>
            Back
          </button>
          <button ref={nextRef} type="button" className="coach__btn coach__btn--primary" onClick={() => (last ? close() : move(1))} data-tutorial-next>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

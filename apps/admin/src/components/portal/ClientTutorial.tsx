'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getSession } from '@/lib/auth';
import { TUTORIAL_EVENT, markTutorialSeen, tutorialSeen } from '@/lib/client-tutorial';

type Step = { title: string; text: string; icon: ReactNode };

const svg = { viewBox: '0 0 24 24', width: 30, height: 30, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

const STEPS: Step[] = [
  {
    title: 'Live Map & Filters',
    text: 'Track your vehicle, home, family and safe zones on the Home map. Tap any pin, or a filter tile in the bottom bar, to inspect it or turn layers on and off.',
    icon: (<svg {...svg}><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z" /><path d="M9 4v14M15 6v14" /></svg>),
  },
  {
    title: 'SOS Panic Button',
    text: 'Tap the SOS button in the centre of the bottom bar for immediate control room dispatch. Pick an emergency type, call dispatch, or tap "I\'m safe" to stand down.',
    icon: (<svg {...svg}><circle cx="12" cy="12" r="8.5" /><path d="M12 8v4.5M12 15.8v.2" /></svg>),
  },
  {
    title: 'Live Cameras & Alarm',
    text: 'Open Cameras to view vehicle dashcams and home CCTV, arm or disarm your alarm, and manage zone bypasses.',
    icon: (<svg {...svg}><rect x="3" y="7" width="13" height="10" rx="2" /><path d="M16 10.5l5-2.5v8l-5-2.5" /></svg>),
  },
  {
    title: 'Chat & Calls',
    text: 'Tap the floating Chat button anywhere to message the control room, family or groups, share photos or your location, or place a call.',
    icon: (<svg {...svg}><path d="M4 5.5h16v10H9l-5 4v-14z" /><path d="M8 9.5h8M8 12.5h5" /></svg>),
  },
  {
    title: 'History, Requests & More',
    text: 'Check trips and alerts in History, or open More for Family Tracking, Safe Zones, Service Requests, Documents and Settings.',
    icon: (<svg {...svg}><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></svg>),
  },
];

const SKIP_PATHS = /^\/portal\/(login|register|set-password|welcome)(\/|$)/;

/** Step-by-step client walkthrough: auto-opens once on first sign-in; replayable from Settings. */
export function ClientTutorial() {
  const pathname = (usePathname() ?? '').replace(/^\/owner\/p\//, '/portal/');
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (SKIP_PATHS.test(pathname)) return;
    const userId = getSession('client')?.user?.id ?? null;
    if (!getSession('client')) return;
    let wantsReplay = false;
    try {
      wantsReplay = new URLSearchParams(window.location.search).get('tutorial') === '1';
    } catch {
      /* ignore */
    }
    if (wantsReplay) {
      setStep(0);
      setOpen(true);
      return;
    }
    if (!tutorialSeen(userId)) {
      // Mark as soon as it opens so it never auto-opens again, even if closed abruptly.
      markTutorialSeen(userId);
      setStep(0);
      setOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    const onStart = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(TUTORIAL_EVENT, onStart);
    return () => window.removeEventListener(TUTORIAL_EVENT, onStart);
  }, []);

  function close() {
    markTutorialSeen(getSession('client')?.user?.id ?? null);
    setOpen(false);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('tutorial') === '1') {
        url.searchParams.delete('tutorial');
        window.history.replaceState(window.history.state, '', url.pathname + (url.search ? url.search : '') + url.hash);
      }
    } catch {
      /* ignore */
    }
  }

  if (!mounted || !open) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return createPortal(
    <div className="ctut" role="dialog" aria-modal="true" aria-labelledby="ctut-title" data-client-tutorial>
      <div className="ctut__scrim" onClick={close} aria-hidden />
      <div className="ctut__card">
        <div className="ctut__top">
          <span className="ctut__count">{step + 1} of {STEPS.length}</span>
          <button type="button" className="ctut__skip" onClick={close} data-tutorial-skip>
            {last ? 'Close' : 'Skip'}
          </button>
        </div>
        <span className="ctut__icon" aria-hidden>{s.icon}</span>
        <h2 id="ctut-title" className="ctut__title">{s.title}</h2>
        <p className="ctut__text">{s.text}</p>
        <div className="ctut__dots" aria-hidden>
          {STEPS.map((_, i) => (
            <i key={i} className={i === step ? 'is-active' : i < step ? 'is-done' : ''} />
          ))}
        </div>
        <div className="ctut__actions">
          <button type="button" className="ctut__btn ctut__btn--ghost" onClick={() => setStep((v) => Math.max(0, v - 1))} disabled={step === 0} data-tutorial-back>
            Back
          </button>
          {last ? (
            <button type="button" className="ctut__btn ctut__btn--primary" onClick={close} data-tutorial-done>
              Get started
            </button>
          ) : (
            <button type="button" className="ctut__btn ctut__btn--primary" onClick={() => setStep((v) => Math.min(STEPS.length - 1, v + 1))} data-tutorial-next>
              Next
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

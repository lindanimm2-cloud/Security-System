'use client';

/**
 * Shared alert feedback engine:
 * - Web Audio API synthesized tones (no external audio files)
 * - SOS Morse & ringtone vibration (navigator.vibrate)
 * - Web Notifications API + in-app high-priority alert banner fallback
 */

export const ALERT_BANNER_EVENT = 'app-alert-banner';

export type AlertBannerDetail = {
  id: string;
  title: string;
  body: string;
  tone: 'panic' | 'call' | 'info';
};

const SOS_VIBRATE = [
  200, 100, 200, 100, 200, 300,
  500, 100, 500, 100, 500, 300,
  200, 100, 200, 100, 200,
];
const RING_VIBRATE = [350, 250, 350, 900];

let audioCtx: AudioContext | null = null;
let activeTimer: number | null = null;
let activeOscs: OscillatorNode[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function unlockAlertAudio(): void {
  getAudioContext();
}

function playTone(freq: number, durationMs: number, volume = 0.14, type: OscillatorType = 'sine', delayMs = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationMs / 1000 + 0.03);
    activeOscs.push(osc);
    osc.onended = () => {
      activeOscs = activeOscs.filter((o) => o !== osc);
    };
  } catch {
    /* ignore blocked autoplay */
  }
}

export function stopAllAlertSounds(): void {
  if (activeTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(activeTimer);
    activeTimer = null;
  }
  for (const osc of activeOscs) {
    try {
      osc.stop();
    } catch {
      /* ignore */
    }
  }
  activeOscs = [];
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      /* ignore */
    }
  }
}

/** Urgent two-tone SOS siren + Morse vibration. Loops until stopAllAlertSounds(). */
export function playSosAlert(loop = true): void {
  stopAllAlertSounds();
  const burst = () => {
    playTone(880, 220, 0.18, 'triangle', 0);
    playTone(660, 220, 0.18, 'triangle', 240);
    playTone(880, 260, 0.18, 'triangle', 480);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(SOS_VIBRATE);
      } catch {
        /* ignore */
      }
    }
  };
  burst();
  if (loop && typeof window !== 'undefined') {
    activeTimer = window.setInterval(burst, 2400);
  }
}

/** Urgent dispatch / incoming call ringtone + pulsing vibration. Loops until stopped. */
export function playDispatchRing(): void {
  stopAllAlertSounds();
  const ring = () => {
    playTone(523.25, 160, 0.16, 'sine', 0);
    playTone(659.25, 160, 0.16, 'sine', 180);
    playTone(783.99, 240, 0.16, 'sine', 360);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(RING_VIBRATE);
      } catch {
        /* ignore */
      }
    }
  };
  ring();
  if (typeof window !== 'undefined') {
    activeTimer = window.setInterval(ring, 1850);
  }
}

/** Subtle notification chime + short buzz. */
export function playNotificationChime(): void {
  playTone(587.33, 120, 0.12, 'sine', 0);
  playTone(880, 180, 0.12, 'sine', 130);
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([100]);
    } catch {
      /* ignore */
    }
  }
}

export async function requestAlertNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function emitAlertBanner(detail: Omit<AlertBannerDetail, 'id'>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AlertBannerDetail>(ALERT_BANNER_EVENT, {
      detail: { ...detail, id: `ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    }),
  );
}

/**
 * Fires a real browser Notification when permission is granted, and always shows
 * an in-app high-priority alert banner fallback when unsupported/blocked (or when forceBanner is true).
 */
export function sendBrowserNotification(
  title: string,
  body: string,
  opts: { tone?: 'panic' | 'call' | 'info'; tag?: string; forceBanner?: boolean } = {},
): void {
  const tone = opts.tone ?? 'info';
  let firedNative = false;
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        tag: opts.tag ?? `alert-${tone}`,
        requireInteraction: tone !== 'info',
      });
      firedNative = true;
    } catch {
      firedNative = false;
    }
  }
  if (!firedNative || opts.forceBanner) {
    emitAlertBanner({ title, body, tone });
  }
}

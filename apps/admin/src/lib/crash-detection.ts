'use client';

import { useSyncExternalStore } from 'react';

/**
 * Automatic Crash Detection (DeviceMotionEvent, iOS 13+ permission + Android)
 * and 5-Press Hardware SOS compatibility (native Capacitor bridge + web fallback).
 */

export type SafetySensorSettings = {
  crashEnabled: boolean;
  hardwareSosEnabled: boolean;
};

const KEY = '4ds-safety-sensors-v1';
export const TEST_CRASH_EVENT = '4ds-test-crash';
export const TEST_FIVE_PRESS_EVENT = '4ds-test-5press';
export const NATIVE_HARDWARE_SOS_EVENT = 'native-hardware-sos';

const DEFAULT_SETTINGS: SafetySensorSettings = {
  crashEnabled: true,
  hardwareSosEnabled: true,
};

let cache: SafetySensorSettings | null = null;
const listeners = new Set<() => void>();

function read(): SafetySensorSettings {
  if (cache) return cache;
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SafetySensorSettings>;
      cache = {
        crashEnabled: p.crashEnabled ?? true,
        hardwareSosEnabled: p.hardwareSosEnabled ?? true,
      };
      return cache;
    }
  } catch {
    /* ignore */
  }
  cache = DEFAULT_SETTINGS;
  return cache;
}

export function updateSafetySensors(patch: Partial<SafetySensorSettings>): SafetySensorSettings {
  const next = { ...read(), ...patch };
  cache = next;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((l) => l());
  return next;
}

export function useSafetySensors(): SafetySensorSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    read,
    () => DEFAULT_SETTINGS,
  );
}

/** iOS 13+ requires an explicit user-gesture requestPermission() for DeviceMotionEvent. */
export async function requestMotionPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') {
    return 'unsupported';
  }
  const DME = DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof DME.requestPermission === 'function') {
    try {
      return await DME.requestPermission();
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}

export function triggerTestCrashAlert(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TEST_CRASH_EVENT));
  }
}

export function triggerTestFivePressSos(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TEST_FIVE_PRESS_EVENT));
  }
}

/** Compute acceleration magnitude in m/s² from a DeviceMotionEvent. */
export function impactMagnitude(e: DeviceMotionEvent): number {
  const a = e.acceleration;
  if (a && (a.x != null || a.y != null || a.z != null)) {
    return Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
  }
  const ag = e.accelerationIncludingGravity;
  if (ag && (ag.x != null || ag.y != null || ag.z != null)) {
    // Subtract ~9.81 m/s² gravity baseline.
    return Math.max(0, Math.hypot(ag.x ?? 0, ag.y ?? 0, ag.z ?? 0) - 9.81);
  }
  return 0;
}

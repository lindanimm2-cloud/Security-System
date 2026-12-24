'use client';

import { useSyncExternalStore } from 'react';
import { FAMILY_HOME } from '@/lib/family-map-data';

/**
 * Shared live panic + confirmed-dispatch store across client, control room and officer tabs.
 * Persisted in localStorage and broadcast via BroadcastChannel + storage events.
 * Strictly: officers ONLY see panics where confirmedByControlRoom === true.
 */

export type OfficerDispatchStatus = 'PENDING' | 'ACCEPTED' | 'EN_ROUTE' | 'ON_SCENE' | 'RESOLVED' | 'DECLINED';

export type LivePanicRecord = {
  incidentId: string;
  clientName: string;
  emergencyType: string;
  source: 'sos' | 'crash' | 'hardware_5press' | 'home_panic';
  address: string;
  phoneLat: number;
  phoneLng: number;
  phoneUpdatedAt: number;
  vehicleId: string;
  vehicleName: string;
  vehicleLat: number;
  vehicleLng: number;
  vehicleSpeedKph: number;
  immobilised: boolean;
  confirmedByControlRoom: boolean;
  confirmedAt: number | null;
  officerStatus: OfficerDispatchStatus;
  active: boolean;
  createdAt: number;
};

const KEY = '4ds-live-panic-v1';
const IMM_KEY = '4ds-demo-client-immobiliser-v1';
const CHANNEL_NAME = '4ds-live-panic';

let cache: LivePanicRecord | null = null;
let loaded = false;
const listeners = new Set<() => void>();
let bc: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!bc) {
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = () => {
        loaded = false;
        listeners.forEach((l) => l());
      };
    } catch {
      return null;
    }
  }
  return bc;
}

function read(): LivePanicRecord | null {
  if (loaded) return cache;
  if (typeof window === 'undefined') return null;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as LivePanicRecord) : null;
  } catch {
    cache = null;
  }
  return cache;
}

function write(next: LivePanicRecord | null) {
  cache = next;
  loaded = true;
  if (typeof window !== 'undefined') {
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    try {
      getChannel()?.postMessage({ ts: Date.now() });
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((l) => l());
}

export function getLivePanic(): LivePanicRecord | null {
  return read();
}

export function useLivePanic(): LivePanicRecord | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      getChannel();
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY || e.key === IMM_KEY) {
          loaded = false;
          cb();
        }
      };
      if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(cb);
        if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
      };
    },
    read,
    () => null,
  );
}

function readImmobilised(vehicleId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(IMM_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(map[vehicleId]);
  } catch {
    return false;
  }
}

export function syncVehicleImmobiliserState(vehicleId: string, on: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(IMM_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      map[vehicleId] = on;
      localStorage.setItem(IMM_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
  }
  const cur = read();
  if (cur && cur.active && (!vehicleId || cur.vehicleId === vehicleId)) {
    write({ ...cur, immobilised: on, vehicleSpeedKph: on ? 0 : cur.vehicleSpeedKph });
  }
}

/** Client raises a panic — NOT confirmed by control room yet. */
export function recordClientPanic(opts: {
  incidentId: string;
  clientName?: string;
  emergencyType?: string;
  source?: LivePanicRecord['source'];
  address?: string;
  phoneLat?: number;
  phoneLng?: number;
  vehicleId?: string;
  vehicleName?: string;
  vehicleLat?: number;
  vehicleLng?: number;
  vehicleSpeedKph?: number;
}): LivePanicRecord {
  const vehicleId = opts.vehicleId ?? 'demo-veh-1';
  const rec: LivePanicRecord = {
    incidentId: opts.incidentId,
    clientName: opts.clientName ?? 'Demo Client',
    emergencyType: opts.emergencyType ?? 'SOS Panic',
    source: opts.source ?? 'sos',
    address: opts.address ?? '12 Jacaranda Close, Sunnyvale Estate',
    phoneLat: opts.phoneLat ?? FAMILY_HOME.lat + 0.0011,
    phoneLng: opts.phoneLng ?? FAMILY_HOME.lng + 0.0014,
    phoneUpdatedAt: Date.now(),
    vehicleId,
    vehicleName: opts.vehicleName ?? 'Sedan',
    vehicleLat: opts.vehicleLat ?? FAMILY_HOME.lat - 0.0022,
    vehicleLng: opts.vehicleLng ?? FAMILY_HOME.lng + 0.0034,
    vehicleSpeedKph: opts.vehicleSpeedKph ?? 38,
    immobilised: readImmobilised(vehicleId),
    confirmedByControlRoom: false,
    confirmedAt: null,
    officerStatus: 'PENDING',
    active: true,
    createdAt: Date.now(),
  };
  write(rec);
  return rec;
}

/** Control room confirms and dispatches an incident to officers. */
export function confirmPanicFromControlRoom(opts: {
  incidentId: string;
  clientName?: string;
  emergencyType?: string;
  address?: string;
  lat?: number;
  lng?: number;
}): void {
  const cur = read();
  if (cur && cur.active && cur.incidentId === opts.incidentId) {
    write({
      ...cur,
      confirmedByControlRoom: true,
      confirmedAt: Date.now(),
      officerStatus: cur.officerStatus === 'DECLINED' ? 'PENDING' : cur.officerStatus,
      address: opts.address ?? cur.address,
    });
    return;
  }
  const vehicleId = 'demo-veh-1';
  write({
    incidentId: opts.incidentId,
    clientName: opts.clientName ?? 'Demo Client',
    emergencyType: opts.emergencyType ?? 'SOS Panic',
    source: 'sos',
    address: opts.address ?? '12 Jacaranda Close, Sunnyvale Estate',
    phoneLat: opts.lat ?? FAMILY_HOME.lat + 0.0014,
    phoneLng: opts.lng ?? FAMILY_HOME.lng + 0.0018,
    phoneUpdatedAt: Date.now(),
    vehicleId,
    vehicleName: 'Sedan',
    vehicleLat: (opts.lat ?? FAMILY_HOME.lat) - 0.0018,
    vehicleLng: (opts.lng ?? FAMILY_HOME.lng) + 0.0029,
    vehicleSpeedKph: 34,
    immobilised: readImmobilised(vehicleId),
    confirmedByControlRoom: true,
    confirmedAt: Date.now(),
    officerStatus: 'PENDING',
    active: true,
    createdAt: Date.now(),
  });
}

export function updateLivePanicCoords(patch: Partial<Pick<LivePanicRecord, 'phoneLat' | 'phoneLng' | 'vehicleLat' | 'vehicleLng' | 'vehicleSpeedKph' | 'address' | 'emergencyType'>>): void {
  const cur = read();
  if (!cur || !cur.active) return;
  write({ ...cur, ...patch, phoneUpdatedAt: Date.now() });
}

export function setOfficerDispatchStatus(status: OfficerDispatchStatus): void {
  const cur = read();
  if (!cur) return;
  write({ ...cur, officerStatus: status, active: status === 'RESOLVED' ? false : cur.active });
}

export function clearLivePanic(): void {
  write(null);
}

/* ---------- Live phone GPS tracking during an active panic ---------- */

let watchId: number | null = null;
let fallbackTimer: number | null = null;
let stepCount = 0;

export function stopLivePhoneTracking(): void {
  if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {
      /* ignore */
    }
    watchId = null;
  }
  if (fallbackTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(fallbackTimer);
    fallbackTimer = null;
  }
}

export function startLivePhoneTracking(
  incidentId: string,
  postLocation?: (lat: number, lng: number, address: string) => void,
): void {
  stopLivePhoneTracking();
  if (typeof window === 'undefined') return;
  stepCount = 0;
  let gotRealGps = false;

  const pushUpdate = (lat: number, lng: number, address?: string) => {
    const cur = read();
    if (!cur || !cur.active || (incidentId && cur.incidentId !== incidentId)) {
      stopLivePhoneTracking();
      return;
    }
    const nextAddr = address ?? cur.address;
    // Also nudge vehicle along slightly if not immobilised so officer sees live moving car + phone.
    const vStep = cur.immobilised ? 0 : 0.00018;
    updateLivePanicCoords({
      phoneLat: lat,
      phoneLng: lng,
      vehicleLat: cur.vehicleLat + vStep * 0.6,
      vehicleLng: cur.vehicleLng + vStep,
      vehicleSpeedKph: cur.immobilised ? 0 : cur.vehicleSpeedKph || 36,
      address: nextAddr,
    });
    postLocation?.(lat, lng, nextAddr);
  };

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          gotRealGps = true;
          pushUpdate(pos.coords.latitude, pos.coords.longitude);
        },
        () => {
          /* fallback interval handles demo movement */
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
      );
    } catch {
      /* fallback interval handles demo movement */
    }
  }

  // Realistic moving demo fallback when GPS is unavailable or stationary in browser.
  fallbackTimer = window.setInterval(() => {
    if (gotRealGps) return;
    stepCount += 1;
    const cur = read();
    if (!cur || !cur.active) {
      stopLivePhoneTracking();
      return;
    }
    const angle = stepCount * 0.35;
    const lat = cur.phoneLat + Math.sin(angle) * 0.00014;
    const lng = cur.phoneLng + Math.cos(angle) * 0.00016;
    pushUpdate(lat, lng);
  }, 3000);
}

/** Device-aware Maps navigation URL (Apple Maps on iOS/macOS, Google Maps otherwise). */
export function deviceMapsUrl(lat: number, lng: number): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isApple = /iPad|iPhone|iPod|Macintosh/i.test(ua);
  if (isApple) {
    return `https://maps.apple.com/?daddr=${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

'use client';

import { useCallback, useEffect, useState } from 'react';

/** Demo home security state (arm mode, zones, gate, home panic, log) kept in localStorage. */
export type HomeArmMode = 'ARMED' | 'ARMED_STAY' | 'ARMED_NIGHT' | 'DISARMED';
export type ZoneStatus = 'secure' | 'open' | 'triggered' | 'bypassed';
export type GateStatus = 'closed' | 'opening' | 'open' | 'closing';

export type HomeZone = {
  id: string;
  name: string;
  kind: 'door' | 'garage' | 'pir' | 'beam';
  /** Sensor reading when not bypassed / triggered */
  base: 'secure' | 'open';
  bypassed: boolean;
  triggered: boolean;
};

export type HomeLogEntry = { at: number; text: string };

export type HomeSecurityState = {
  mode: HomeArmMode;
  zones: HomeZone[];
  gate: GateStatus;
  gateUntil: number | null;
  panic: boolean;
  panicZone: string | null;
  /** Demo siren sounding until this time (ms). */
  sirenUntil?: number | null;
  log: HomeLogEntry[];
};

export const HOME_ALIAS = '12 Jacaranda Close, Sunnyvale Estate';
const KEY = '4ds-home-security-demo-v1';
const EVENT = '4ds-home-security-change';
const GATE_OPEN_MS = 20000;
const GATE_MOVE_MS = 2500;

function defaultState(): HomeSecurityState {
  return {
    mode: 'ARMED',
    zones: [
      { id: 'z1', name: 'Front door', kind: 'door', base: 'secure', bypassed: false, triggered: false },
      { id: 'z2', name: 'Garage', kind: 'garage', base: 'secure', bypassed: false, triggered: false },
      { id: 'z3', name: 'Kitchen PIR', kind: 'pir', base: 'secure', bypassed: false, triggered: false },
      { id: 'z4', name: 'Lounge PIR', kind: 'pir', base: 'secure', bypassed: false, triggered: false },
      { id: 'z5', name: 'Perimeter beam', kind: 'beam', base: 'secure', bypassed: false, triggered: false },
    ],
    gate: 'closed',
    gateUntil: null,
    panic: false,
    panicZone: null,
    log: [{ at: Date.now() - 3600_000, text: 'Armed away · all zones secure' }],
  };
}

function read(): HomeSecurityState {
  if (typeof window === 'undefined') return defaultState();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as HomeSecurityState;
    if (!parsed || !Array.isArray(parsed.zones)) return defaultState();
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

/** Advance timed gate states (opening → open → closing → closed). */
function settle(s: HomeSecurityState, now = Date.now()): { state: HomeSecurityState; changed: boolean } {
  let st = s;
  let changed = false;
  if (st.gate === 'opening' && st.gateUntil != null && now >= st.gateUntil) {
    st = { ...st, gate: 'open', gateUntil: (st.gateUntil ?? now) + GATE_OPEN_MS };
    changed = true;
  }
  if (st.gate === 'open' && st.gateUntil != null && now >= st.gateUntil) {
    st = { ...st, gate: 'closing', gateUntil: now + GATE_MOVE_MS, log: addLog(st.log, 'Gate auto-closing') };
    changed = true;
  }
  if (st.gate === 'closing' && st.gateUntil != null && now >= st.gateUntil) {
    st = { ...st, gate: 'closed', gateUntil: null, log: addLog(st.log, 'Gate closed') };
    changed = true;
  }
  return { state: st, changed };
}

function addLog(log: HomeLogEntry[], text: string): HomeLogEntry[] {
  return [{ at: Date.now(), text }, ...log].slice(0, 30);
}

function write(s: HomeSecurityState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

function update(fn: (s: HomeSecurityState) => HomeSecurityState) {
  const cur = settle(read()).state;
  write(fn(cur));
}

export function zoneStatus(z: HomeZone): ZoneStatus {
  if (z.triggered) return 'triggered';
  if (z.bypassed) return 'bypassed';
  return z.base;
}

export const ZONE_STATUS_LABEL: Record<ZoneStatus, string> = {
  secure: 'Secure',
  open: 'Open',
  triggered: 'Triggered',
  bypassed: 'Bypassed',
};

export const GATE_STATUS_LABEL: Record<GateStatus, string> = {
  closed: 'Closed',
  opening: 'Opening…',
  open: 'Open',
  closing: 'Closing…',
};

/** Zones that stop the house being fully armed (open and not bypassed). */
export function blockingZones(s: HomeSecurityState): HomeZone[] {
  return s.zones.filter((z) => !z.bypassed && z.base === 'open');
}

export const HOME_MODE_LABEL: Record<HomeArmMode, string> = {
  ARMED: 'Armed away',
  ARMED_STAY: 'Armed stay',
  ARMED_NIGHT: 'Armed night',
  DISARMED: 'Disarmed',
};

/**
 * Which zones each arm mode watches.
 * Away: everything. Stay: perimeter only (doors, garage, beam). Night: perimeter + living areas.
 */
export function zoneArmedInMode(z: HomeZone, mode: HomeArmMode): boolean {
  if (mode === 'DISARMED') return false;
  if (mode === 'ARMED') return true;
  if (mode === 'ARMED_STAY') return z.kind !== 'pir';
  return true; // ARMED_NIGHT: perimeter + kitchen/lounge PIRs (bedrooms have no sensors)
}

export const SIREN_MS = 12000;

export function sirenOn(s: HomeSecurityState, now = Date.now()): boolean {
  return !!s.sirenUntil && s.sirenUntil > now;
}

/** Demo: sound the house siren (hold control). */
export function soundSiren() {
  update((s) => ({ ...s, sirenUntil: Date.now() + SIREN_MS, log: addLog(s.log, 'Siren sounded from app · control room notified') }));
}

export function silenceSiren() {
  update((s) => (s.sirenUntil ? { ...s, sirenUntil: null, log: addLog(s.log, 'Siren silenced') } : s));
}

export function setHomeMode(mode: HomeArmMode): { ok: boolean; message: string } {
  let result = { ok: true, message: '' };
  update((s) => {
    if (mode === 'ARMED') {
      const blocked = blockingZones(s);
      if (blocked.length) {
        result = { ok: false, message: `Can't arm away: ${blocked.map((z) => z.name).join(', ')} open. Close or bypass it.` };
        return s;
      }
    }
    const label = HOME_MODE_LABEL[mode];
    result = { ok: true, message: label };
    const zones = mode === 'DISARMED' ? s.zones.map((z) => ({ ...z, triggered: false })) : s.zones;
    return {
      ...s,
      mode,
      zones,
      panic: mode === 'DISARMED' ? false : s.panic,
      panicZone: mode === 'DISARMED' ? null : s.panicZone,
      sirenUntil: mode === 'DISARMED' ? null : s.sirenUntil ?? null,
      log: addLog(s.log, label + (mode !== 'DISARMED' && s.zones.some((z) => z.bypassed) ? ` · bypassed: ${s.zones.filter((z) => z.bypassed).map((z) => z.name).join(', ')}` : '')),
    };
  });
  return result;
}

export function toggleZoneBypass(id: string) {
  update((s) => {
    const zones = s.zones.map((z) => (z.id === id ? { ...z, bypassed: !z.bypassed } : z));
    const z = zones.find((x) => x.id === id);
    return { ...s, zones, log: addLog(s.log, `${z?.name} ${z?.bypassed ? 'bypassed' : 'bypass removed'}`) };
  });
}

/** Demo: flip a zone between Secure and Open (e.g. a door left open). */
export function toggleZoneOpen(id: string) {
  update((s) => {
    const zones = s.zones.map((z) => (z.id === id ? { ...z, base: z.base === 'open' ? 'secure' : 'open', triggered: false } as HomeZone : z));
    return { ...s, zones };
  });
}

export function openGate() {
  update((s) => {
    if (s.gate === 'open' || s.gate === 'opening') return s;
    return { ...s, gate: 'opening', gateUntil: Date.now() + GATE_MOVE_MS, log: addLog(s.log, 'Gate opened remotely') };
  });
}

export function closeGate() {
  update((s) => {
    if (s.gate === 'closed' || s.gate === 'closing') return s;
    return { ...s, gate: 'closing', gateUntil: Date.now() + GATE_MOVE_MS, log: addLog(s.log, 'Gate closed remotely') };
  });
}

export function startHomePanic(zoneId?: string) {
  update((s) => {
    const zone = s.zones.find((z) => z.id === (zoneId ?? 'z1'));
    const zones = s.zones.map((z) => (z.id === zone?.id ? { ...z, triggered: true, bypassed: false } : z));
    return { ...s, panic: true, panicZone: zone?.name ?? null, zones, log: addLog(s.log, `HOME PANIC · ${zone?.name ?? 'Panic button'} · control room notified`) };
  });
}

export function clearHomePanic() {
  update((s) => ({
    ...s,
    panic: false,
    panicZone: null,
    zones: s.zones.map((z) => ({ ...z, triggered: false })),
    log: addLog(s.log, 'Home panic cleared'),
  }));
}

export function useHomeSecurity(): HomeSecurityState {
  const [state, setState] = useState<HomeSecurityState>(() => defaultState());
  const refresh = useCallback(() => {
    const { state: st, changed } = settle(read());
    if (changed) write(st);
    else setState(st);
  }, []);
  useEffect(() => {
    refresh();
    const onChange = () => setState(settle(read()).state);
    window.addEventListener(EVENT, onChange);
    window.addEventListener('storage', onChange);
    const t = window.setInterval(refresh, 1000);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener('storage', onChange);
      window.clearInterval(t);
    };
  }, [refresh]);
  return state;
}

export function homeStatusKey(s: HomeSecurityState): 'armed' | 'stay' | 'night' | 'disarmed' | 'panic' {
  if (s.panic) return 'panic';
  if (s.mode === 'ARMED') return 'armed';
  if (s.mode === 'ARMED_STAY') return 'stay';
  if (s.mode === 'ARMED_NIGHT') return 'night';
  return 'disarmed';
}

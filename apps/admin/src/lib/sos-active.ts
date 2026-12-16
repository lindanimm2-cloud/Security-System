'use client';

import { useSyncExternalStore } from 'react';

/** SEC-15: the received generic panic stays active after the round fan closes. */
export type ActivePanic = {
  incidentId: string | null;
  ref: string | null;
  picked: string | null;
  pickedLabel: string | null;
  /** Round type buttons expanded (true) or collapsed to the RECEIVED toggle (false). */
  fanOpen: boolean;
};

let current: ActivePanic | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setActivePanic(next: ActivePanic | null) {
  current = next;
  emit();
}

export function updateActivePanic(patch: Partial<ActivePanic>) {
  if (!current) return;
  current = { ...current, ...patch };
  emit();
}

export function setPanicFanOpen(fanOpen: boolean) {
  if (!current || current.fanOpen === fanOpen) return;
  current = { ...current, fanOpen };
  emit();
}

export function togglePanicFan() {
  if (!current) return;
  current = { ...current, fanOpen: !current.fanOpen };
  emit();
}

export function getActivePanic() {
  return current;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useActivePanic(): ActivePanic | null {
  return useSyncExternalStore(subscribe, getActivePanic, () => null);
}

/** The pill asks the dock SOS launcher to reopen the received-panic fan. */

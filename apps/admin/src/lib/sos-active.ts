'use client';

import { useSyncExternalStore } from 'react';
import { stopAllAlertSounds } from '@/lib/alert-feedback';
import { clearLivePanic, stopLivePhoneTracking } from '@/lib/live-panic-store';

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
  if (next) {
    // A new panic started: only suppress the incidents ended before it.
    endedAll = false;
    if (next.incidentId) endedIncidentIds.delete(next.incidentId);
  }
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

/** SEC-17: bumped whenever a panic is ended (fan "I'm safe" or the vehicle card), so map cards refresh. */
let endedSeq = 0;
const endListeners = new Set<() => void>();
export function notifyPanicEnded() {
  endedSeq++;
  endListeners.forEach((l) => l());
}
export function usePanicEndedSeq(): number {
  return useSyncExternalStore(
    (l) => {
      endListeners.add(l);
      return () => {
        endListeners.delete(l);
      };
    },
    () => endedSeq,
    () => 0,
  );
}

/**
 * SEC-19: one shared "I'm safe / end panic" used by the SOS fan and the live-map vehicle card.
 * Clears the shared active-panic state at once, closes the overlay of every mounted SOS launcher,
 * tells the live page to drop the panic UI, then cancels on the server.
 */
type EndListener = () => void;
const resetListeners = new Set<EndListener>();
export function onPanicEndedReset(l: EndListener) {
  resetListeners.add(l);
  return () => {
    resetListeners.delete(l);
  };
}

let endedAt = 0;
let endedIncidentIds = new Set<string>();
let endedAll = false;

/** True while stale polling data for a panic that was ended must not re-show panic UI. */
export function isPanicSuppressed(incidentId?: string | null): boolean {
  if (!endedAt) return false;
  if (endedAll) return true;
  if (incidentId && endedIncidentIds.has(incidentId)) return true;
  // A different, newer incident is a new panic.
  return false;
}

export function clearPanicSuppression() {
  endedAt = 0;
  endedAll = false;
  endedIncidentIds = new Set();
}

export async function endPanicEverywhere(
  post: (path: string, body: unknown) => Promise<unknown>,
): Promise<void> {
  const a = current;
  endedAt = Date.now();
  if (a?.incidentId) endedIncidentIds.add(a.incidentId);
  else endedAll = true;
  stopAllAlertSounds();
  stopLivePhoneTracking();
  clearLivePanic();
  setActivePanic(null);
  resetListeners.forEach((l) => l());
  notifyPanicEnded();
  try {
    await post('/client/panic/cancel', { reason: 'Client marked safe from SOS' });
  } catch {
    /* the local UI is cleared regardless */
  }
  notifyPanicEnded();
}

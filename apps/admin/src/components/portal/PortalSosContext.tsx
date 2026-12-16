'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SosKind } from '@/components/portal/PortalSosLauncher';

/**
 * Lets a page (e.g. the live map) tell the shell's tab-bar SOS button which
 * vehicle / location / address an alert should carry, and who to notify after.
 */
export type PortalSosTarget = {
  vehicleId?: string | null;
  location?: { lat: number; lng: number } | null;
  address?: string | null;
  onSent?: (kind: SosKind) => void;
};

type Ctx = { target: PortalSosTarget | null; setTarget: (t: PortalSosTarget | null) => void };

const PortalSosCtx = createContext<Ctx>({ target: null, setTarget: () => {} });

export function PortalSosProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<PortalSosTarget | null>(null);
  const value = useMemo(() => ({ target, setTarget }), [target]);
  return <PortalSosCtx.Provider value={value}>{children}</PortalSosCtx.Provider>;
}

export function usePortalSosTarget(): PortalSosTarget | null {
  return useContext(PortalSosCtx).target;
}

/** Register the current page's SOS context while it is mounted. */
export function useRegisterPortalSos(target: PortalSosTarget) {
  const { setTarget } = useContext(PortalSosCtx);
  const { vehicleId, location, address } = target;
  // Keep the latest callback without re-registering on every render.
  const sentRef = useRef(target.onSent);
  sentRef.current = target.onSent;
  const onSent = useCallback((kind: SosKind) => sentRef.current?.(kind), []);
  const lat = location?.lat;
  const lng = location?.lng;
  useEffect(() => {
    setTarget({
      vehicleId,
      location: lat != null && lng != null ? { lat, lng } : null,
      address,
      onSent,
    });
  }, [setTarget, vehicleId, lat, lng, address, onSent]);
  useEffect(() => () => setTarget(null), [setTarget]);
}

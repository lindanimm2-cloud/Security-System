'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi, type ApiResponse } from '@/lib/api-client';

/** Camera as returned by the surveillance / client-vehicle / fleet APIs. */
export type OpsCamera = {
  id: string;
  name: string;
  locationLabel?: string | null;
  channel?: number;
  status: string;
  snapshotUrl?: string | null;
  isLiveCapable?: boolean;
  isInterior?: boolean;
  streamUrl?: string | null;
  placement?: string | null;
};

export type OpsSurveillanceSite = {
  id: string;
  name: string;
  address?: string | null;
  alarmStatus?: string | null;
  cameras?: OpsCamera[];
  client?: { id?: string; name?: string; phone?: string | null } | null;
};

export type OpsClientVehicle = {
  id: string;
  registration: string;
  make?: string;
  model?: string;
  owner?: string;
  ownerId?: string;
  trackerLinked?: boolean;
  theftRecovery?: boolean;
  emergencyStatus?: string | null;
  immobiliserOn?: boolean;
  doorsLocked?: boolean;
  status?: string;
  hornActive?: boolean;
  cameras?: OpsCamera[];
  updatedAt?: string | null;
};

export type OpsFleetUnit = {
  id: string;
  callSign?: string;
  registration?: string;
  status?: string;
  cameras?: OpsCamera[];
  crew?: { officerId: string; name: string; role?: string; status?: string }[];
};

export type OpsResources = {
  sites: OpsSurveillanceSite[];
  clientVehicles: OpsClientVehicle[];
  fleet: OpsFleetUnit[];
  loading: boolean;
  /** Per-source load errors (shown as "unavailable" rather than hidden). */
  errors: { sites?: string; clientVehicles?: string; fleet?: string };
  reload: () => void;
};

/**
 * Existing control-room data sources reused by the incident / asset panels:
 * surveillance sites (CCTV), client vehicles (tracker + immobiliser + dash cams) and company fleet.
 */
export function useOpsResources(): OpsResources {
  const [sites, setSites] = useState<OpsSurveillanceSite[]>([]);
  const [clientVehicles, setClientVehicles] = useState<OpsClientVehicle[]>([]);
  const [fleet, setFleet] = useState<OpsFleetUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<OpsResources['errors']>({});
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const next: OpsResources['errors'] = {};
    const msg = (e: unknown) => (e instanceof Error ? e.message : 'Unavailable');
    void Promise.all([
      adminApi
        .get<ApiResponse<{ sites?: OpsSurveillanceSite[] }>>('/control-room/surveillance')
        .then((r) => alive && setSites(r?.data?.sites ?? []))
        .catch((e) => (next.sites = msg(e))),
      adminApi
        .get<ApiResponse<OpsClientVehicle[]>>('/control-room/client-vehicles')
        .then((r) => alive && setClientVehicles(Array.isArray(r?.data) ? r.data : []))
        .catch((e) => (next.clientVehicles = msg(e))),
      adminApi
        .get<ApiResponse<OpsFleetUnit[]>>('/control-room/fleet')
        .then((r) => alive && setFleet(Array.isArray(r?.data) ? r.data : []))
        .catch((e) => (next.fleet = msg(e))),
    ]).finally(() => {
      if (!alive) return;
      setErrors(next);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { sites, clientVehicles, fleet, loading, errors, reload };
}

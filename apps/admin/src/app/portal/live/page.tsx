'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ErrorAlert } from '@/components/ErrorAlert';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { PortalLayout } from '@/components/portal/PortalLayout';
import {
  PortalLiveSheet,
  type PortalLiveAsset,
} from '@/components/portal/PortalLiveSheet';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { demoTelemetryFor } from '@/lib/demo-telemetry';
import { ClientVehicleRemote } from '@/components/vehicle/ClientVehicleRemote';

type Overview = {
  user: { firstName: string; trackingEnabled: boolean; address: string | null; lastKnownLat?: number | null; lastKnownLng?: number | null };
  vehicles?: {
    id: string;
    registration: string;
    make: string;
    model: string;
    lastKnownLat?: number | null;
    lastKnownLng?: number | null;
    speed?: number | null;
    theftRecovery?: boolean;
    emergencyStatus?: string | null;
    immobiliserOn?: boolean;
    doorsLocked?: boolean;
  }[];
  family: { id: string; name: string; trackingEnabled: boolean; lastKnownLat?: number | null; lastKnownLng?: number | null }[];
};

const LiveMap = dynamic(() => import('@/components/portal/PortalLiveMapCanvas'), {
  ssr: false,
  loading: () => <LoadingSpinner label="Loading live map…" fullScreen />,
});

export default function PortalLivePage() {
  return (
    <PortalLayout>
      <LiveContent />
    </PortalLayout>
  );
}

function LiveContent() {
  const router = useRouter();
  const { data, loading, error, reload } = useApi(
    () => clientApi.get<ApiResponse<Overview>>('/client/overview'),
    [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mapStyle, setMapStyle] = useState<'road' | 'sat'>('road');

  const assets = useMemo<PortalLiveAsset[]>(() => {
    const ov = data?.data;
    if (!ov) return [];
    const list: PortalLiveAsset[] = [];
    const vehicles = ov.vehicles ?? [];
    for (const v of vehicles) {
      const lat = v.lastKnownLat ?? -29.8587 + (hash(v.id) % 100) / 2000;
      const lng = v.lastKnownLng ?? 31.0218 + (hash(v.id + 'x') % 100) / 2000;
      const speed = v.speed ?? demoTelemetryFor(v.id).speedKph;
      list.push({
        id: v.id,
        kind: 'vehicle',
        label: `${v.make} ${v.model}`.trim() || v.registration,
        registration: v.registration,
        address: ov.user.address,
        lat,
        lng,
        speed,
        online: true,
        href: `/portal/vehicles/${v.id}`,
      });
    }
    for (const f of ov.family ?? []) {
      if (f.lastKnownLat == null || f.lastKnownLng == null) continue;
      list.push({
        id: f.id,
        kind: 'family',
        label: f.name,
        lat: f.lastKnownLat,
        lng: f.lastKnownLng,
        speed: 0,
        online: f.trackingEnabled,
        href: '/portal/family',
      });
    }
    if (
      list.length === 0 &&
      ov.user.lastKnownLat != null &&
      ov.user.lastKnownLng != null
    ) {
      list.push({
        id: 'self',
        kind: 'self',
        label: ov.user.firstName || 'You',
        address: ov.user.address,
        lat: ov.user.lastKnownLat,
        lng: ov.user.lastKnownLng,
        speed: 0,
        online: ov.user.trackingEnabled,
        href: '/portal/location',
      });
    }
    // Demo fallback so Live always has something to show
    if (list.length === 0) {
      const t = demoTelemetryFor('demo-cab');
      list.push({
        id: 'demo-cab',
        kind: 'vehicle',
        label: 'Demo response vehicle',
        registration: 'ND 4DS GP',
        address: ov.user.address || 'Morningside, Durban',
        lat: -29.835,
        lng: 31.002,
        speed: t.speedKph,
        online: true,
        href: '/portal/vehicles',
      });
    }
    return list;
  }, [data]);

  useEffect(() => {
    if (!selectedId && assets[0]) setSelectedId(assets[0].id);
  }, [assets, selectedId]);

  if (loading && !data) return <LoadingSpinner label="Loading live map…" fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const selected = assets.find((a) => a.id === selectedId) ?? assets[0] ?? null;
  const selectedVehicle = (data?.data?.vehicles ?? []).find((v) => v.id === selected?.id);

  return (
    <div className="portal-live" data-map-style={mapStyle}>
      <div className="portal-live__top">
        <button
          type="button"
          className="portal-live-pill"
          onClick={() => setPickerOpen((v) => !v)}
        >
          <span className="portal-live-pill__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3Z" />
            </svg>
          </span>
          <span className="portal-live-pill__text">
            <strong>{selected?.label ?? 'Select asset'}</strong>
            <small>
              {selected
                ? `${selected.online === false ? 'Offline' : 'Online'} · ${Math.round(selected.speed ?? 0)} km/h`
                : 'No trackers'}
            </small>
          </span>
        </button>
        <button
          type="button"
          className="portal-live-layers"
          aria-label="Map layers"
          onClick={() => setMapStyle((s) => (s === 'road' ? 'sat' : 'road'))}
          title={mapStyle === 'road' ? 'Switch to satellite' : 'Switch to roadmap'}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 7.5 12 4l8 3.5-8 3.5L4 7.5Z" />
            <path d="M4 12.2 12 15.7l8-3.5" />
            <path d="M4 16.8 12 20.3l8-3.5" />
          </svg>
        </button>
      </div>

      {pickerOpen && (
        <div className="portal-live-picker">
          {assets.map((asset) => (
            <button
              key={asset.id}
              type="button"
              className={asset.id === selected?.id ? 'is-active' : ''}
              onClick={() => {
                setSelectedId(asset.id);
                setPickerOpen(false);
              }}
            >
              {asset.label}
            </button>
          ))}
          <Link href="/portal?dashboard=1" className="portal-live-picker__dash">
            Open classic dashboard
          </Link>
        </div>
      )}

      <div className="portal-live__map">
        <LiveMap
          assets={assets}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          mapStyle={mapStyle}
        />
      </div>

      <PortalLiveSheet
        asset={selected}
        onCommand={() => {
          if (selected?.kind === 'vehicle' && selectedVehicle) setCommandOpen(true);
          else router.push(selected?.href || '/portal/vehicles');
        }}
      />

      {commandOpen && selectedVehicle && (
        <div className="portal-live-command">
          <div className="portal-live-command__panel">
            <div className="portal-live-command__bar">
              <strong>Command · {selectedVehicle.registration}</strong>
              <button type="button" className="btn-ghost" onClick={() => setCommandOpen(false)}>
                Close
              </button>
            </div>
            <ClientVehicleRemote
              compact
              vehicle={{
                id: selectedVehicle.id,
                registration: selectedVehicle.registration,
                make: selectedVehicle.make,
                model: selectedVehicle.model,
                doorsLocked: selectedVehicle.doorsLocked,
                immobiliserOn: selectedVehicle.immobiliserOn,
                theftRecovery: selectedVehicle.theftRecovery,
                emergencyStatus: selectedVehicle.emergencyStatus,
              }}
              onUpdated={() => void reload({ silent: true })}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

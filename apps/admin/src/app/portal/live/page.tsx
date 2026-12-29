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
import { PortalSosLauncher } from '@/components/portal/PortalSosLauncher';
import { useRegisterPortalSos } from '@/components/portal/PortalSosContext';
import { PortalAlertsBell } from '@/components/portal/PortalAlertsBell';
import { ClientPanicVehicleCard } from '@/components/portal/ClientImmobiliser';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import { BasemapSwitcher, useBasemapStyle } from '@/components/maps/BasemapSwitcher';
import { HouseGlyph } from '@/components/portal/PortalHomeSheet';
import { HomeSecurityCard } from '@/components/portal/HomeSecurityCard';
import { MapOverviewCard } from '@/components/portal/MapOverviewCard';
import { personalHomeAlias } from '@/lib/owner-personal';
import { HOME_ALIAS, startHomePanic, useHomeSecurity } from '@/lib/home-security-demo';
import {
  HOUSE_STATUS_META,
  PROPERTY_PLACES,
  houseStatusFrom,
  liveProgress,
  positionOnRoute,
  routeForRegistration,
} from '@/lib/nexus-demo/places';
import { TUTORIAL_PREPARE_EVENT, type TutorialPrepareDetail } from '@/lib/client-tutorial';
import { isPanicSuppressed, usePanicEndedSeq } from '@/lib/sos-active';
import { familyAgo, familyMapMembers, familyMapZones, type FamilyApiMember, type SafeZoneApi } from '@/lib/family-map-data';
import type { HomeFamilyMember } from '@/components/portal/HomeMapFamilyLayer';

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
  properties?: { id: string; name: string; alarmStatus: string; alarmLinked: boolean }[];
  recentIncidents?: { id: string; type: string; status: string; title: string; isSilent: boolean; time: string }[];
  recentActivity?: { title: string; detail: string; time: string }[];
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
  // Map overview bar is the default; an asset card opens only after a pin / overview tile tap.
  const [detailOpen, setDetailOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mapStyle, setMapStyle] = useBasemapStyle();
  const [tick, setTick] = useState(() => Date.now());
  const [immobilisedIds, setImmobilisedIds] = useState<string[]>([]);
  const [demoPanic, setDemoPanic] = useState(false);
  const [demoSpeed, setDemoSpeed] = useState<number | null>(null);
  const [demoHomePanic, setDemoHomePanic] = useState(false);
  const [ownerView, setOwnerView] = useState(false);
  const [focusNonce, setFocusNonce] = useState(0);
  const homeSec = useHomeSecurity();
  // SEC-20: family members sharing location + safe zones (same source as Family Tracking).
  const { data: famData } = useApi(() => clientApi.get<ApiResponse<{ members: FamilyApiMember[] }>>('/client/family'), []);
  const { data: zoneData } = useApi(() => clientApi.get<ApiResponse<SafeZoneApi[]>>('/client/safe-zones'), []);
  const familyMembers = useMemo(() => familyMapMembers(famData?.data?.members ?? []), [famData]);
  const safeZones = useMemo(() => familyMapZones(zoneData?.data ?? []), [zoneData]);
  const [showFamily, setShowFamily] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [familyPick, setFamilyPick] = useState<HomeFamilyMember | null>(null);

  // Demo vehicles advance along road-snapped routes; refresh positions every few seconds.
  useEffect(() => {
    const t = window.setInterval(() => setTick(Date.now()), 3000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    // Demo preview: /portal/live?panic=1 shows the active-panic immobiliser card.
    setDemoPanic(isDemoMode() && new URLSearchParams(window.location.search).get('panic') === '1');
    const sp = Number(new URLSearchParams(window.location.search).get('speed'));
    setDemoHomePanic(isDemoMode() && new URLSearchParams(window.location.search).get('homepanic') === '1');
    setOwnerView(window.location.pathname.startsWith('/owner'));
    if (isDemoMode() && new URLSearchParams(window.location.search).get('homepanic') === '1') startHomePanic();
    if (isDemoMode() && Number.isFinite(sp) && new URLSearchParams(window.location.search).has('speed')) setDemoSpeed(sp);
  }, []);
  // SEC-17: refresh when a panic is ended from the SOS fan or the vehicle card.
  const panicEndedSeq = usePanicEndedSeq();
  useEffect(() => {
    if (!panicEndedSeq) return;
    setDemoPanic(false);
    void reload({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panicEndedSeq]);

  // Keep alarm / panic status live (e.g. after SOS or arm/disarm elsewhere).
  useEffect(() => {
    const t = window.setInterval(() => void reload({ silent: true }), 15000);
    return () => window.clearInterval(t);
  }, [reload]);

  const assets = useMemo<PortalLiveAsset[]>(() => {
    const ov = data?.data;
    if (!ov) return [];
    const list: PortalLiveAsset[] = [];
    const vehicles = ov.vehicles ?? [];
    vehicles.forEach((v, idx) => {
      const route = v.lastKnownLat == null ? routeForRegistration(v.registration) : null;
      const pos = route ? positionOnRoute(route, liveProgress(route, idx)) : null;
      const lat = pos?.lat ?? v.lastKnownLat ?? -29.8587 + (hash(v.id) % 100) / 2000;
      const lng = pos?.lng ?? v.lastKnownLng ?? 31.0218 + (hash(v.id + 'x') % 100) / 2000;
      const speed = pos?.speedKph ?? v.speed ?? demoTelemetryFor(v.id).speedKph;
      list.push({
        id: v.id,
        kind: 'vehicle',
        label: `${v.make} ${v.model}`.trim() || v.registration,
        registration: v.registration,
        address: route ? `En route · ${route.from} → ${route.to}` : ov.user.address,
        lat,
        lng,
        speed,
        headingDeg: pos?.headingDeg,
        online: true,
        href: `/portal/vehicles/${v.id}`,
        immobilised: immobilisedIds.includes(v.id),
      });
    });
    const panicOpen = (ov.recentIncidents ?? []).some((i) => i.status === 'OPEN' && (i.type === 'PANIC' || i.isSilent));
    // Only emergencies this client raised (SOS sheet) — not unrelated site alarms in the feed.
    const emergencyOpen = (ov.recentIncidents ?? []).some(
      (i) => i.status === 'OPEN' && (i.type === 'FIRE' || i.type === 'MEDICAL') && /^(fire|medical) alert$/i.test(i.title),
    );
    (ov.properties ?? []).forEach((p, idx) => {
      const place = PROPERTY_PLACES[p.id];
      if (!place || idx > 0) return;
      list.push({
        id: `home:${p.id}`,
        kind: 'home',
        label: idx === 0 ? 'Home' : p.name.split('—')[0].trim(),
        address: personalHomeAlias(HOME_ALIAS),
        lat: place.lat,
        lng: place.lng,
        speed: 0,
        online: p.alarmLinked,
        houseStatus: houseStatusFrom(homeSec.mode, { panic: homeSec.panic || demoHomePanic || (idx === 0 && panicOpen) }),
        href: '/portal/home',
      });
    });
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
    if (ownerView) {
      for (const a of list) {
        if (a.id === 'demo-veh-1') a.label = 'Personal Sedan';
        if (a.id === 'demo-veh-2') a.label = 'Work Bakkie';
      }
    }
    return list;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, tick, immobilisedIds, homeSec.mode, homeSec.panic, demoHomePanic, ownerView]);

  useEffect(() => {
    if (!selectedId && assets[0]) setSelectedId(assets[0].id);
  }, [assets, selectedId]);

  // Show the default map overview while the tour explains the map.
  useEffect(() => {
    const onPrepare = (e: Event) => {
      const detail = (e as CustomEvent<TutorialPrepareDetail>).detail;
      if (!detail?.active || homeSec.panic || demoHomePanic || demoPanic) return;
      setDetailOpen(false);
      setCommandOpen(false);
      setPickerOpen(false);
    };
    window.addEventListener(TUTORIAL_PREPARE_EVENT, onPrepare);
    return () => window.removeEventListener(TUTORIAL_PREPARE_EVENT, onPrepare);
  }, [homeSec.panic, demoHomePanic, demoPanic]);

  // Home panic: zoom into the house and open the home card (shows the triggered zone).
  const homePanicNow = homeSec.panic || demoHomePanic;
  useEffect(() => {
    if (!homePanicNow) return;
    const home = assets.find((a) => a.kind === 'home');
    if (home) setSelectedId(home.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homePanicNow, assets.length]);

  // SOS context for the tab-bar SOS (phones) and the map SOS (desktop).
  const sosSel = assets.find((a) => a.id === selectedId) ?? assets[0] ?? null;
  const sosVehicle = (data?.data?.vehicles ?? []).find((v) => v.id === sosSel?.id);
  const sosTarget = {
    vehicleId: sosSel?.kind === 'vehicle' && sosVehicle ? sosVehicle.id : null,
    location: sosSel ? { lat: sosSel.lat, lng: sosSel.lng } : null,
    address: sosSel?.address ?? data?.data?.user.address ?? null,
    onSent: () => void reload({ silent: true }),
  };
  useRegisterPortalSos(sosTarget);

  if (loading && !data) return <LoadingSpinner label="Loading live map…" fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const selected = assets.find((a) => a.id === selectedId) ?? assets[0] ?? null;
  const selectedVehicle = (data?.data?.vehicles ?? []).find((v) => v.id === selected?.id);
  const vIdx = (data?.data?.vehicles ?? []).findIndex((v) => v.id === selected?.id);
  const selRoute = selectedVehicle ? routeForRegistration(selectedVehicle.registration) : null;
  const selPos = selRoute ? positionOnRoute(selRoute, liveProgress(selRoute, Math.max(0, vIdx), tick)) : null;
  const selectedProperty =
    selected?.kind === 'home' ? (data?.data?.properties ?? []).find((p) => `home:${p.id}` === selected.id) ?? null : null;
  const panicIncident = (data?.data?.recentIncidents ?? []).find(
    (i) => i.status === 'OPEN' && (i.type === 'PANIC' || i.isSilent) && !isPanicSuppressed(i.id),
  );
  const panicVehicles = data?.data?.vehicles ?? [];
  const panicVehicle =
    (selectedVehicle && panicVehicles.includes(selectedVehicle) ? selectedVehicle : null) ?? panicVehicles[0] ?? null;
  const panicVehicleAsset = panicVehicle ? assets.find((a) => a.id === panicVehicle.id) ?? null : null;
  const panicActive = Boolean(panicVehicle) && (Boolean(panicIncident) || demoPanic);

  const groups: { title: string; items: PortalLiveAsset[] }[] = [
    { title: 'Vehicles', items: assets.filter((a) => a.kind === 'vehicle') },
    { title: 'Properties', items: assets.filter((a) => a.kind === 'home') },
    { title: 'People', items: assets.filter((a) => a.kind === 'family' || a.kind === 'self') },
  ].filter((g) => g.items.length > 0);

  return (
    <div className={`portal-live map-style--${mapStyle}`} data-map-style={mapStyle}>
      <div className="portal-live__top">
        <button
          type="button"
          className={`portal-live-pill${panicActive || homePanicNow ? " is-panic" : ""}`}
          onClick={() => setPickerOpen((v) => !v)}
        >
          <span className="portal-live-pill__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3Z" />
            </svg>
          </span>
          <span className="portal-live-pill__text">
            <strong>{detailOpen || panicActive || homePanicNow ? selected?.label ?? 'Select asset' : 'Live map'}</strong>
            <small>
              {!detailOpen && !panicActive && !homePanicNow
                ? 'Map overview · tap to choose'
                : selected
                ? `${selected.online === false ? 'Offline' : 'Online'} · ${Math.round(selected.speed ?? 0)} km/h`
                : 'No trackers'}
            </small>
          </span>
        </button>
        <div className="portal-live__tools">
          <PortalAlertsBell />
          <BasemapSwitcher
            value={mapStyle}
            onChange={setMapStyle}
            className="portal-live-bm"
            overlays={[
              { id: 'family', label: 'Family', on: showFamily, onToggle: () => setShowFamily((v) => !v) },
              { id: 'zones', label: 'Safe zones', on: showZones, onToggle: () => setShowZones((v) => !v) },
            ]}
          />
        </div>
      </div>

      {/* Desktop: raised SOS at the bottom-centre of the map. Phones use the tab-bar SOS. */}
      <PortalSosLauncher
        variant="map"
        vehicleId={sosTarget.vehicleId}
        location={sosTarget.location}
        address={sosTarget.address}
        onSent={sosTarget.onSent}
      />

      {pickerOpen && (
        <div className="portal-live-picker">
          <Link href="/portal/dashboard" className="portal-live-picker__dash portal-live-picker__home">
            <HouseGlyph size={16} /> Dashboard
          </Link>
          {groups.map((g) => (
            <div key={g.title} style={{ display: 'contents' }}>
              <div className="portal-live-picker__group">{g.title}</div>
              {g.items.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  className={`portal-live-picker__row ${asset.id === selected?.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedId(asset.id);
                    setDetailOpen(true);
                    setFocusNonce((n) => n + 1);
                    setPickerOpen(false);
                  }}
                >
                  <i
                    style={{
                      background:
                        asset.kind === 'home'
                          ? HOUSE_STATUS_META[asset.houseStatus ?? 'disarmed'].color
                          : asset.online === false
                            ? '#71717a'
                            : '#22c55e',
                    }}
                  />
                  {asset.label}
                  <small>
                    {asset.kind === 'home'
                      ? HOUSE_STATUS_META[asset.houseStatus ?? 'disarmed'].label
                      : asset.kind === 'vehicle'
                        ? `${Math.round(asset.speed ?? 0)} km/h`
                        : asset.online === false
                          ? 'Off'
                          : 'Live'}
                  </small>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="portal-live__map">
        <LiveMap
          assets={assets}
          selectedId={selected?.id ?? null}
          onSelect={(id) => {
            setSelectedId(id);
            setDetailOpen(true);
            setFocusNonce((n) => n + 1);
          }}
          mapStyle={mapStyle}
          trail={selPos?.trail ?? null}
          route={selPos?.full ?? null}
          cameraMode={
            homeSec.panic || demoHomePanic
              ? 'home-panic'
              : panicActive
                ? 'car-panic'
                : selected?.kind === 'home'
                  ? 'home'
                  : 'fit'
          }
          homeId={assets.find((a) => a.kind === 'home')?.id ?? null}
          focusNonce={focusNonce}
          familyMembers={familyMembers}
          safeZones={safeZones}
          showFamily={showFamily}
          showZones={showZones}
          activeFamilyId={familyPick?.id ?? null}
          onFamilyPick={(m) => setFamilyPick((cur) => (cur?.id === m.id ? null : m))}
          panicActive={panicActive}
        />
        {familyPick && showFamily ? (
          <div className="home-fam__card" role="dialog" aria-label={`${familyPick.name} location`} data-family-card>
            <span className={`home-fam__card-avatar${familyPick.me ? ' is-me' : ''}`} aria-hidden>
              {familyPick.name.split(/\s+/).map((p) => p[0] ?? '').join('').slice(0, 2).toUpperCase()}
            </span>
            <span className="home-fam__card-meta">
              <strong>{familyPick.name}</strong>
              <small>
                {familyPick.me
                  ? 'Your location · sharing on'
                  : `${familyPick.relationship ?? 'Family member'} · Last seen ${familyAgo(familyPick.lastLocationAt ?? null, 4 + Math.max(0, familyPick.idx ?? 0) * 11)}`}
              </small>
            </span>
            <Link href={ownerView ? '/owner/p/location' : '/portal/location'} className="home-fam__card-link">
              Family Tracking
            </Link>
            <button type="button" className="home-fam__card-close" aria-label="Close" onClick={() => setFamilyPick(null)}>
              ×
            </button>
          </div>
        ) : null}
      </div>

      {panicActive && panicVehicle ? (
        <ClientPanicVehicleCard
          vehicleId={panicVehicle.id}
          vehicleName={ownerView ? (panicVehicle.id === 'demo-veh-2' ? 'Work Bakkie' : 'Personal Sedan') : 'Sedan'}
          speedKph={demoSpeed ?? (demoPanic && !panicIncident ? 0 : panicVehicleAsset?.speed ?? 0)}
          place="Near Gateway mall"
          onSafe={() => {
            setDemoPanic(false);
            void reload({ silent: true });
          }}
          onImmobilisedChange={(imm) =>
            setImmobilisedIds((prev) => {
              const has = prev.includes(panicVehicle.id);
              if (imm === has) return prev;
              return imm ? [...prev, panicVehicle.id] : prev.filter((id) => id !== panicVehicle.id);
            })
          }
        />
      ) : !detailOpen && !homePanicNow ? (
        <MapOverviewCard
          vehicles={assets.filter((a) => a.kind === 'vehicle')}
          homes={assets.filter((a) => a.kind === 'home')}
          familyCount={familyMembers.filter((m) => m.tracking).length}
          zoneCount={safeZones.length}
          showFamily={showFamily}
          showZones={showZones}
          onPickAsset={(id) => {
            setSelectedId(id);
            setDetailOpen(true);
            setFocusNonce((n) => n + 1);
          }}
          onToggleFamily={() => setShowFamily((v) => !v)}
          onToggleZones={() => setShowZones((v) => !v)}
        />
      ) : selectedProperty && selected ? (
        <HomeSecurityCard propertyId={selectedProperty.id} camerasHref={ownerView ? '/owner/cameras' : '/portal/cameras'} layoutHref={ownerView ? '/owner/home#house-3d' : '/portal/home-security#house-3d'} startPeek={homePanicNow} onBack={homePanicNow ? undefined : () => setDetailOpen(false)} />
      ) : (
      <PortalLiveSheet
        asset={selected}
        onBack={() => setDetailOpen(false)}
        onCommand={() => {
          if (selected?.kind === 'vehicle' && selectedVehicle) setCommandOpen(true);
          else router.push(selected?.href || '/portal/vehicles');
        }}
      />
      )}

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

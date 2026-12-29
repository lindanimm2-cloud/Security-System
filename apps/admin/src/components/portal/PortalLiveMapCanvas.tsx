'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PortalBasemap } from '@/components/portal/PortalBasemap';
import { clientIcon, vehicleIcon } from '@/components/maps/map-icons';
import { houseMarkerIcon } from '@/components/maps/house-marker';
import { HomeMapFamilyLayer, type HomeFamilyMember } from '@/components/portal/HomeMapFamilyLayer';
import type { FamilyMapZone } from '@/components/portal/FamilyTrackingMap';
import { AT_HOME_RADIUS_M, FAMILY_HOME, distanceM, isAtHome } from '@/lib/family-map-data';
import { useLivePanic } from '@/lib/live-panic-store';
import { PanicCamera, panicPhoneIcon, shiftIcon } from '@/components/maps/panic-camera';

/** Short vehicle name for the Home label ("Personal Sedan" → "Sedan"). */
function shortVehicleName(label: string) {
  const parts = label.trim().split(/\s+/);
  return parts.length > 1 && /^(personal|work|demo)$/i.test(parts[0]) ? parts.slice(1).join(' ') : label;
}
import { demoTelemetryFor } from '@/lib/demo-telemetry';
import type { PortalLiveAsset } from './PortalLiveSheet';

export type PortalCameraMode = 'fit' | 'car-panic' | 'home-panic' | 'home';

/**
 * Camera behaviour:
 * - fit (default): show the house and the selected car together; widens as the car drives further from home.
 * - car-panic: follow the car (previous behaviour).
 * - home-panic: zoom into the house.
 * - home: the house card is open; centre on the house.
 */
function CameraController({
  assets,
  selectedId,
  mode,
  homeId,
  focusNonce,
  emergency = false,
}: {
  assets: PortalLiveAsset[];
  selectedId: string | null;
  mode: PortalCameraMode;
  homeId: string | null;
  focusNonce: number;
  emergency?: boolean;
}) {
  const map = useMap();
  const home = assets.find((a) => a.id === homeId) ?? assets.find((a) => a.kind === 'home') ?? null;
  const selected = assets.find((a) => a.id === selectedId) ?? null;
  const car =
    selected?.kind === 'vehicle' ? selected : assets.find((a) => a.kind === 'vehicle') ?? null;
  const userMoved = useRef(false);
  const lastKey = useRef<string>('');

  useEffect(() => {
    map.invalidateSize();
    const onDrag = () => {
      userMoved.current = true;
    };
    map.on('dragstart', onDrag);
    return () => {
      map.off('dragstart', onDrag);
    };
  }, [map]);

  const key = `${mode}|${selectedId ?? ''}|${focusNonce}`;
  useEffect(() => {
    // A new selection / mode / tap resets manual panning.
    userMoved.current = false;
    lastKey.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, emergency]);

  const homeLat = home?.lat;
  const homeLng = home?.lng;
  const carLat = car?.lat;
  const carLng = car?.lng;
  const selLat = selected?.lat;
  const selLng = selected?.lng;

  useEffect(() => {
    if (assets.length === 0) return;
    if (emergency) return;
    if (userMoved.current && lastKey.current === key) return;
    const size = map.getSize();
    const phone = size.x <= 900;
    const padding: L.FitBoundsOptions = {
      paddingTopLeft: [40, phone ? 130 : 90],
      paddingBottomRight: [40, phone ? 330 : 220],
      maxZoom: 16,
    };
    if (mode === 'home-panic' && homeLat != null && homeLng != null) {
      map.flyTo([homeLat, homeLng], 18, { duration: 0.8 });
      return;
    }
    if (mode === 'home' && homeLat != null && homeLng != null) {
      map.flyTo([homeLat, homeLng], 17, { duration: 0.6 });
      return;
    }
    if (mode === 'car-panic') {
      const t = selected?.kind === 'vehicle' ? selected : car;
      if (t) map.flyTo([t.lat, t.lng], Math.max(map.getZoom(), 16), { duration: 0.55 });
      return;
    }
    // fit
    if (selected && selected.kind !== 'vehicle' && selected.kind !== 'home' && selLat != null && selLng != null) {
      map.flyTo([selLat, selLng], Math.max(map.getZoom(), 16), { duration: 0.55 });
      return;
    }
    if (homeLat != null && homeLng != null && carLat != null && carLng != null) {
      const bounds = L.latLngBounds([homeLat, homeLng], [carLat, carLng]);
      if (lastKey.current === key && map.getBounds().contains(bounds.pad(0.05))) {
        // both still comfortably in view: leave the camera alone
        const inner = map.getBounds().pad(-0.12);
        if (inner.contains([carLat, carLng]) && inner.contains([homeLat, homeLng])) return;
      }
      map.fitBounds(bounds, { ...padding, animate: true, duration: 0.6 });
      return;
    }
    const t = selected ?? assets[0];
    if (t) map.flyTo([t.lat, t.lng], Math.max(map.getZoom(), 15), { duration: 0.55 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, mode, homeLat, homeLng, carLat, carLng, selLat, selLng, assets.length, emergency]);
  return null;
}

function BasemapSwitch({ style }: { style: 'road' | 'sat' | 'hybrid' }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map, style]);
  return <PortalBasemap key={style} style={style} />;
}

/** Markers that always select + fly/zoom on click or tap, even when already selected. */
function AssetMarkers({
  assets,
  selectedId,
  onSelect,
  hiddenIds,
  homeAtHome,
  panicActive = false,
  panicShifts,
}: {
  assets: PortalLiveAsset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Vehicles folded into the Home label while they are at home. */
  hiddenIds?: Set<string>;
  homeAtHome?: { vehicles: string[]; people: string[] };
  panicActive?: boolean;
  panicShifts?: Map<string, number>;
}) {
  return (
    <>
      {assets.filter((asset) => !hiddenIds?.has(asset.id)).map((asset) => {
        const selected = asset.id === selectedId;
        const heading = asset.kind === 'vehicle' ? asset.headingDeg ?? demoTelemetryFor(asset.id, asset.speed).headingDeg : null;
        const icon =
          asset.kind === 'home'
            ? houseMarkerIcon({ status: asset.houseStatus ?? 'disarmed', label: asset.label, selected, atHome: homeAtHome })
            : asset.kind === 'vehicle'
              ? vehicleIcon(panicActive ? 'STOLEN' : asset.online === false ? 'TOW' : 'CLIENT', { heading, label: asset.label, selected })
              : clientIcon(asset.kind === 'family' ? 'FAMILY_MEMBER' : 'STANDARD', { label: asset.label, selected });
        if (asset.kind === 'home' || asset.kind === 'vehicle') {
          const opts = icon.options as L.DivIconOptions;
          const panic = panicActive && asset.kind === 'vehicle';
          opts.html = String(opts.html).replace(
            '<div class="mt ',
            `<div data-tour="${asset.kind}-pin"${panic ? ' data-panic-vehicle' : ''} class="mt ${panic ? 'mt--panic-vehicle ' : ''}`,
          );
          if (panic) shiftIcon(icon, panicShifts?.get(asset.id) ?? 0);
        }
        return (
          <Marker
            key={asset.id}
            position={[asset.lat, asset.lng]}
            icon={icon}
            keyboard
            title={asset.label}
            riseOnHover
            zIndexOffset={panicActive && asset.kind === 'vehicle' ? 1200 : selected ? 800 : asset.kind === 'home' ? 300 : 0}
            eventHandlers={{
              click: () => {
                onSelect(asset.id);
              },
            }}
          />
        );
      })}
      {assets
        .filter((a) => a.kind === 'vehicle' && a.immobilised && !hiddenIds?.has(a.id))
        .map((a) => (
          <Marker
            key={`${a.id}-immobilised`}
            position={[a.lat, a.lng]}
            interactive={false}
            keyboard={false}
            zIndexOffset={900}
            icon={L.divIcon({
              className: 'cimm-marker-wrap',
              html: '<span class="cimm-marker-anchor"><span class="cimm-marker-badge"><i class="cimm-marker-lock"></i>IMMOBILISED</span></span>',
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            })}
          />
        ))}
    </>
  );
}

export default function PortalLiveMapCanvas({
  assets,
  selectedId,
  onSelect,
  mapStyle = 'road',
  trail,
  route,
  cameraMode = 'fit',
  homeId = null,
  focusNonce = 0,
  familyMembers = [],
  safeZones = [],
  showFamily = true,
  showZones = true,
  activeFamilyId = null,
  onFamilyPick,
  panicActive = false,
}: {
  assets: PortalLiveAsset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  mapStyle?: 'road' | 'sat' | 'hybrid';
  /** Road-snapped path travelled so far by the selected vehicle */
  trail?: [number, number][] | null;
  /** Full planned/typical road route for context */
  route?: [number, number][] | null;
  cameraMode?: PortalCameraMode;
  homeId?: string | null;
  /** Bumped on every marker / picker tap so re-selecting re-frames the map. */
  focusNonce?: number;
  /** SEC-20: family members + safe zones from Family Tracking. */
  familyMembers?: HomeFamilyMember[];
  safeZones?: FamilyMapZone[];
  showFamily?: boolean;
  showZones?: boolean;
  activeFamilyId?: string | null;
  onFamilyPick?: (m: HomeFamilyMember) => void;
  panicActive?: boolean;
}) {
  // SEC-22: people / vehicles at Home are folded into the Home pin label until they move away.
  const livePanic = useLivePanic();
  const activePanic = livePanic?.active ? livePanic : null;
  const emergency = panicActive || Boolean(activePanic) || cameraMode === 'home-panic';
  const home = assets.find((a) => a.kind === 'home') ?? null;
  const homePos = home ? { lat: home.lat, lng: home.lng } : FAMILY_HOME;
  // During any active panic every vehicle stays visible as its own pin.
  const atHomeVehicles = emergency ? [] : assets.filter((a) => a.kind === 'vehicle' && isAtHome(a, homePos));
  const hiddenIds = new Set(atHomeVehicles.map((a) => a.id));
  const sharing = showFamily ? familyMembers.filter((m) => m.tracking) : [];
  const atHomePeople = sharing.filter((m) => isAtHome(m, homePos));
  const awayMembers = familyMembers.filter((m) => !atHomePeople.includes(m));
  const me = familyMembers.find((m) => m.me) ?? null;
  const validLivePhone = Boolean(activePanic && Number.isFinite(activePanic.phoneLat) && Number.isFinite(activePanic.phoneLng));
  const phonePos = validLivePhone && activePanic
    ? { lat: activePanic.phoneLat, lng: activePanic.phoneLng }
    : me
      ? { lat: me.lat, lng: me.lng }
      : homePos;
  const homeAtHome = {
    vehicles: atHomeVehicles.map((a) => shortVehicleName(a.label)),
    people: atHomePeople.filter((m) => !(emergency && m.me)).map((m) => (m.name ?? '').split(' ')[0]),
  };

  const panicCars = assets.filter((a) => a.kind === 'vehicle');
  const panicCar =
    panicCars.find((a) => a.id === selectedId) ??
    panicCars.find((a) => a.id === activePanic?.vehicleId) ??
    panicCars[0] ??
    null;
  const panicCarPos = panicCar
    ? { lat: panicCar.lat, lng: panicCar.lng }
    : activePanic
      ? { lat: activePanic.vehicleLat, lng: activePanic.vehicleLng }
      : homePos;

  // Separate pins visually when the car, phone and/or Home are stacked at the same place.
  const panicShifts = new Map<string, number>();
  if (emergency) {
    panicCars.forEach((a, i) => {
      const nearPhone = distanceM(a, phonePos) < AT_HOME_RADIUS_M;
      const nearHome = distanceM(a, homePos) < AT_HOME_RADIUS_M;
      const nearCar = panicCars.some((b, j) => j !== i && distanceM(a, b) < AT_HOME_RADIUS_M);
      if (a.id === panicCar?.id) {
        if (nearPhone || nearHome || nearCar) panicShifts.set(a.id, nearPhone ? -55 : 55);
      } else if (nearPhone || nearHome || nearCar) {
        panicShifts.set(a.id, panicCar && distanceM(a, panicCar) < AT_HOME_RADIUS_M ? 0 : -55);
      }
    });
  }
  const phoneShift =
    distanceM(phonePos, panicCarPos) < AT_HOME_RADIUS_M || distanceM(phonePos, homePos) < AT_HOME_RADIUS_M ? 55 : 0;

  const center = assets[0]
    ? ([assets[0].lat, assets[0].lng] as [number, number])
    : ([-29.7277, 31.0664] as [number, number]);

  return (
    <MapContainer center={center} zoom={15} scrollWheelZoom zoomControl={false} className="portal-live-map leaflet-map">
      <BasemapSwitch style={mapStyle} />
      <CameraController
        assets={assets}
        selectedId={selectedId}
        mode={cameraMode}
        homeId={homeId}
        focusNonce={focusNonce}
        emergency={emergency}
      />
      <PanicCamera
        active={emergency}
        resetKey={String(focusNonce)}
        points={
          emergency
            ? [
                [panicCarPos.lat, panicCarPos.lng],
                [phonePos.lat, phonePos.lng],
                ...(cameraMode === 'home-panic' ? [[homePos.lat, homePos.lng] as [number, number]] : []),
              ]
            : []
        }
      />
      {route && route.length > 1 ? (
        <Polyline positions={route} pathOptions={{ color: '#111827', weight: 4, opacity: 0.18, dashArray: '2 8', lineCap: 'round' }} interactive={false} />
      ) : null}
      {trail && trail.length > 1 ? (
        <>
          <Polyline positions={trail} pathOptions={{ color: '#052e1c', weight: 7, opacity: 0.25, lineCap: 'round', lineJoin: 'round' }} interactive={false} />
          <Polyline positions={trail} pathOptions={{ color: '#22c55e', weight: 4, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }} interactive={false} />
        </>
      ) : null}
      <HomeMapFamilyLayer
        members={emergency ? awayMembers.filter((m) => !m.me) : awayMembers}
        zones={safeZones}
        showFamily={showFamily}
        showZones={showZones}
        activeId={activeFamilyId}
        onPick={(m) => onFamilyPick?.(m)}
      />
      <AssetMarkers assets={assets} selectedId={selectedId} onSelect={onSelect} hiddenIds={hiddenIds} homeAtHome={homeAtHome} panicActive={emergency} panicShifts={panicShifts} />
      {emergency ? (
        <Marker
          position={[phonePos.lat, phonePos.lng]}
          icon={panicPhoneIcon(phoneShift)}
          interactive={false}
          keyboard={false}
          zIndexOffset={1150}
          title="Your phone"
        />
      ) : null}
      {emergency && !panicCar && activePanic ? (
        <Marker
          position={[panicCarPos.lat, panicCarPos.lng]}
          icon={shiftIcon(vehicleIcon('STOLEN', { label: activePanic.vehicleName }), phoneShift ? -55 : 0)}
          interactive={false}
          keyboard={false}
          zIndexOffset={1200}
        />
      ) : null}
    </MapContainer>
  );
}

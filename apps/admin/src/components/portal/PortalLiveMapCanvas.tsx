'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MapBasemap } from '@/components/maps/MapBasemap';
import { clientIcon, vehicleIcon } from '@/components/maps/map-icons';
import { houseMarkerIcon } from '@/components/maps/house-marker';
import { demoTelemetryFor } from '@/lib/demo-telemetry';
import type { PortalLiveAsset } from './PortalLiveSheet';

function FocusSelected({ asset }: { asset: PortalLiveAsset | null }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map]);
  useEffect(() => {
    if (!asset) return;
    map.flyTo([asset.lat, asset.lng], Math.max(map.getZoom(), 16), { duration: 0.55 });
    // follow the selected asset by id only — live position ticks shouldn't re-fly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset?.id, map]);
  return null;
}

function BasemapSwitch({ style }: { style: 'road' | 'sat' | 'hybrid' }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map, style]);
  return <MapBasemap key={style} light style={style} />;
}

/** Markers that always select + fly/zoom on click or tap, even when already selected. */
function AssetMarkers({
  assets,
  selectedId,
  onSelect,
}: {
  assets: PortalLiveAsset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const map = useMap();
  return (
    <>
      {assets.map((asset) => {
        const selected = asset.id === selectedId;
        const heading = asset.kind === 'vehicle' ? asset.headingDeg ?? demoTelemetryFor(asset.id, asset.speed).headingDeg : null;
        const icon =
          asset.kind === 'home'
            ? houseMarkerIcon({ status: asset.houseStatus ?? 'disarmed', label: asset.label, selected })
            : asset.kind === 'vehicle'
              ? vehicleIcon(asset.online === false ? 'TOW' : 'CLIENT', { heading, label: asset.label, selected })
              : clientIcon(asset.kind === 'family' ? 'FAMILY_MEMBER' : 'STANDARD', { label: asset.label, selected });
        return (
          <Marker
            key={asset.id}
            position={[asset.lat, asset.lng]}
            icon={icon}
            keyboard
            title={asset.label}
            riseOnHover
            zIndexOffset={selected ? 800 : asset.kind === 'home' ? 300 : 0}
            eventHandlers={{
              click: () => {
                onSelect(asset.id);
                map.flyTo([asset.lat, asset.lng], Math.min(18, Math.max(map.getZoom() + 1, 17)), { duration: 0.6 });
              },
            }}
          />
        );
      })}
      {assets
        .filter((a) => a.kind === 'vehicle' && a.immobilised)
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
}: {
  assets: PortalLiveAsset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  mapStyle?: 'road' | 'sat' | 'hybrid';
  /** Road-snapped path travelled so far by the selected vehicle */
  trail?: [number, number][] | null;
  /** Full planned/typical road route for context */
  route?: [number, number][] | null;
}) {
  const center = assets[0]
    ? ([assets[0].lat, assets[0].lng] as [number, number])
    : ([-29.7277, 31.0664] as [number, number]);

  return (
    <MapContainer center={center} zoom={15} scrollWheelZoom zoomControl={false} className="portal-live-map leaflet-map">
      <BasemapSwitch style={mapStyle} />
      <FocusSelected asset={assets.find((a) => a.id === selectedId) ?? assets[0] ?? null} />
      {route && route.length > 1 ? (
        <Polyline positions={route} pathOptions={{ color: '#111827', weight: 4, opacity: 0.18, dashArray: '2 8', lineCap: 'round' }} interactive={false} />
      ) : null}
      {trail && trail.length > 1 ? (
        <>
          <Polyline positions={trail} pathOptions={{ color: '#052e1c', weight: 7, opacity: 0.25, lineCap: 'round', lineJoin: 'round' }} interactive={false} />
          <Polyline positions={trail} pathOptions={{ color: '#22c55e', weight: 4, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }} interactive={false} />
        </>
      ) : null}
      <AssetMarkers assets={assets} selectedId={selectedId} onSelect={onSelect} />
    </MapContainer>
  );
}

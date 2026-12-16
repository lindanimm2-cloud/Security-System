'use client';

import { useEffect } from 'react';
import { MapContainer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapBasemap } from '@/components/maps/MapBasemap';
import { clientIcon } from '@/components/maps/map-icons';
import { demoTelemetryFor } from '@/lib/demo-telemetry';
import type { PortalLiveAsset } from './PortalLiveSheet';

function FocusSelected({ asset }: { asset: PortalLiveAsset | null }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map]);
  useEffect(() => {
    if (!asset) return;
    map.flyTo([asset.lat, asset.lng], 16, { duration: 0.55 });
  }, [asset?.id, asset?.lat, asset?.lng, map]);
  return null;
}

function BasemapSwitch({ style }: { style: 'road' | 'sat' }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map, style]);
  return <MapBasemap key={style} light style={style} />;
}

function headingArrowIcon(label: string, headingDeg: number, selected: boolean) {
  const safe = label.replace(/[<>&"]/g, '');
  return L.divIcon({
    className: 'portal-live-marker',
    html: `
      <div class="portal-live-marker__stack ${selected ? 'is-selected' : ''}">
        <div class="portal-live-marker__label">${safe}</div>
        <div class="portal-live-marker__heading" style="transform: rotate(${headingDeg}deg)" aria-hidden>
          <span></span>
        </div>
      </div>
    `,
    iconSize: [168, 72],
    iconAnchor: [84, 60],
  });
}

export default function PortalLiveMapCanvas({
  assets,
  selectedId,
  onSelect,
  mapStyle = 'road',
}: {
  assets: PortalLiveAsset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  mapStyle?: 'road' | 'sat';
}) {
  const center = assets[0]
    ? ([assets[0].lat, assets[0].lng] as [number, number])
    : ([-29.8587, 31.0218] as [number, number]);

  return (
    <MapContainer center={center} zoom={15} scrollWheelZoom zoomControl={false} className="portal-live-map leaflet-map">
      <BasemapSwitch style={mapStyle} />
      <FocusSelected asset={assets.find((a) => a.id === selectedId) ?? assets[0] ?? null} />
      {assets.map((asset) => {
        const selected = asset.id === selectedId;
        const heading = demoTelemetryFor(asset.id, asset.speed).headingDeg;
        const icon =
          asset.kind === 'vehicle' || selected
            ? headingArrowIcon(asset.label, heading, selected)
            : clientIcon(asset.kind === 'family' ? 'FAMILY_MEMBER' : 'STANDARD');
        return (
          <Marker
            key={asset.id}
            position={[asset.lat, asset.lng]}
            icon={icon}
            zIndexOffset={selected ? 600 : 0}
            eventHandlers={{ click: () => onSelect(asset.id) }}
          />
        );
      })}
    </MapContainer>
  );
}

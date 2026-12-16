'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PortalBasemap } from '@/components/portal/PortalBasemap';

export type FamilyMapMember = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tracking: boolean;
  me?: boolean;
};

export type FamilyMapZone = { id: string; name: string; lat: number; lng: number; radiusM: number };

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function memberIcon(m: FamilyMapMember) {
  return L.divIcon({
    className: 'fam-map__marker-wrap',
    html: `<span class="fam-map__marker${m.me ? ' is-me' : ''}${m.tracking ? '' : ' is-off'}"><b>${initials(m.name)}</b><em>${m.name.split(' ')[0]}</em></span>`,
    iconSize: [44, 56],
    iconAnchor: [22, 20],
  });
}

function FitAll({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    const t = window.setTimeout(() => {
      map.invalidateSize();
      if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
      else if (points.length === 1) map.setView(points[0], 14);
    }, 60);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

/** Family tracking mini map: same street tiles as the live map, member markers + safe zone circles. */
export default function FamilyTrackingMap({ members, zones }: { members: FamilyMapMember[]; zones: FamilyMapZone[] }) {
  const points: [number, number][] = [
    ...members.map((m) => [m.lat, m.lng] as [number, number]),
    ...zones.map((z) => [z.lat, z.lng] as [number, number]),
  ];
  const center: [number, number] = points[0] ?? [-29.7262, 31.0646];
  return (
    <MapContainer center={center} zoom={13} className="fam-map__leaflet" zoomControl={false} attributionControl scrollWheelZoom={false}>
      <PortalBasemap style="road" />
      {zones.map((z) => (
        <Circle
          key={z.id}
          center={[z.lat, z.lng]}
          radius={z.radiusM}
          pathOptions={{ color: '#22c55e', weight: 2, fillColor: '#22c55e', fillOpacity: 0.12 }}
        />
      ))}
      {members.map((m) => (
        <Marker key={m.id} position={[m.lat, m.lng]} icon={memberIcon(m)} />
      ))}
      <FitAll points={points} />
    </MapContainer>
  );
}

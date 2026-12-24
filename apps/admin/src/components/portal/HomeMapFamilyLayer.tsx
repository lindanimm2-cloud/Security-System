'use client';

import L from 'leaflet';
import { Circle, Marker } from 'react-leaflet';
import type { FamilyMapMember, FamilyMapZone } from '@/components/portal/FamilyTrackingMap';

export type HomeFamilyMember = FamilyMapMember & { lastLocationAt?: string | null; relationship?: string | null; idx?: number };

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function memberIcon(m: FamilyMapMember, active: boolean) {
  return L.divIcon({
    className: 'fam-map__marker-wrap home-fam__marker-wrap',
    html: `<span class="fam-map__marker home-fam__marker${m.me ? ' is-me' : ''}${active ? ' is-active' : ''}"><b>${esc(initials(m.name))}</b><em>${esc(m.name.split(' ')[0])}</em></span>`,
    iconSize: [44, 56],
    iconAnchor: [22, 20],
  });
}

function zoneIcon(name: string) {
  return L.divIcon({
    className: 'home-fam__zone-wrap',
    html: `<span class="home-fam__zone">${esc(name)}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Family members sharing location + safe zone circles on the Home / Live map (same data as Family Tracking). */
export function HomeMapFamilyLayer({
  members,
  zones,
  showFamily,
  showZones,
  activeId,
  onPick,
}: {
  members: HomeFamilyMember[];
  zones: FamilyMapZone[];
  showFamily: boolean;
  showZones: boolean;
  activeId: string | null;
  onPick: (m: HomeFamilyMember) => void;
}) {
  return (
    <>
      {showZones
        ? zones.map((z) => (
            <Circle
              key={`zone-${z.id}`}
              center={[z.lat, z.lng]}
              radius={z.radiusM}
              interactive={false}
              pathOptions={{ color: '#22c55e', weight: 2, fillColor: '#22c55e', fillOpacity: 0.12 }}
            />
          ))
        : null}
      {showZones
        ? zones.map((z) => (
            <Marker key={`zone-lbl-${z.id}`} position={[z.lat, z.lng]} icon={zoneIcon(z.name)} interactive={false} keyboard={false} zIndexOffset={-200} />
          ))
        : null}
      {showFamily
        ? members
            .filter((m) => m.tracking)
            .map((m) => (
              <Marker
                key={`fam-${m.id}`}
                position={[m.lat, m.lng]}
                icon={memberIcon(m, activeId === m.id)}
                keyboard
                title={m.name}
                zIndexOffset={activeId === m.id ? 700 : 200}
                eventHandlers={{ click: () => onPick(m) }}
              />
            ))
        : null}
    </>
  );
}

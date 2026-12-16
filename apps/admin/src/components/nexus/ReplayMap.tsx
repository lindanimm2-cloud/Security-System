'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useState } from 'react';
import type { LatLngTuple } from 'leaflet';
import { CircleMarker, MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { MapBasemap } from '@/components/maps/MapBasemap';
import { InvalidateOnResize } from '@/components/maps/useInvalidateOnResize';
import { vehicleIcon } from '@/components/maps/map-icons';
import type { TripPoint } from '@/lib/nexus-demo/fleet';

function useLight() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const read = () => setLight(document.documentElement.getAttribute('data-theme') === 'light');
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return light;
}

function Fit({ pts, tripId }: { pts: LatLngTuple[]; tripId: string }) {
  const map = useMap();
  useEffect(() => {
    if (pts.length < 2) return;
    const t = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
      map.fitBounds(pts, { paddingTopLeft: [40, 40], paddingBottomRight: [40, 170], maxZoom: 15 });
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, map]);
  return null;
}

function Follow({ at, on }: { at: LatLngTuple; on: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (on) map.panTo(at, { animate: true, duration: 0.25 });
  }, [at, on, map]);
  return null;
}

export default function ReplayMap({
  tripId,
  points,
  index,
  follow,
  kind,
  onPick,
}: {
  tripId: string;
  points: TripPoint[];
  index: number;
  follow: boolean;
  kind: string;
  onPick: (i: number) => void;
}) {
  const light = useLight();
  const all = useMemo(() => points.map((p) => [p.lat, p.lng] as LatLngTuple), [points]);
  const done = all.slice(0, index + 1);
  const cur = points[Math.min(index, points.length - 1)];
  const icon = useMemo(() => vehicleIcon(kind.toUpperCase(), { heading: cur?.headingDeg ?? 0, selected: true }), [kind, cur?.headingDeg]);
  if (!cur) return null;
  return (
    <MapContainer center={[cur.lat, cur.lng]} zoom={14} style={{ height: '100%', width: '100%' }} zoomControl={false} attributionControl={false}>
      <MapBasemap light={light} />
      <InvalidateOnResize />
      <Fit pts={all} tripId={tripId} />
      <Follow at={[cur.lat, cur.lng]} on={follow} />
      <Polyline positions={all} pathOptions={{ color: light ? '#a1a1aa' : '#52525b', weight: 5, opacity: 0.8 }} />
      <Polyline positions={done} pathOptions={{ color: '#34d399', weight: 5 }} />
      <CircleMarker center={all[0]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#34d399', fillOpacity: 1 }}>
        <Tooltip direction="top">Start</Tooltip>
      </CircleMarker>
      <CircleMarker center={all[all.length - 1]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#ef4444', fillOpacity: 1 }}>
        <Tooltip direction="top">End</Tooltip>
      </CircleMarker>
      {points.map((p, i) =>
        p.event ? (
          <CircleMarker
            key={i}
            center={[p.lat, p.lng]}
            radius={7}
            pathOptions={{ color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1 }}
            eventHandlers={{ click: () => onPick(i) }}
          >
            <Tooltip direction="top">{p.event}</Tooltip>
          </CircleMarker>
        ) : null,
      )}
      <Marker position={[cur.lat, cur.lng]} icon={icon} zIndexOffset={1000} />
    </MapContainer>
  );
}

'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useState } from 'react';
import { Circle, MapContainer, Marker, Tooltip, useMap } from 'react-leaflet';
import { MapBasemap } from '@/components/maps/MapBasemap';
import { InvalidateOnResize } from '@/components/maps/useInvalidateOnResize';
import { beaconIcon } from '@/components/maps/map-icons';
import type { DemoEquipment } from '@/lib/nexus-demo/fleet';

function Fly({ to }: { to: DemoEquipment | null }) {
  const map = useMap();
  useEffect(() => {
    if (to) map.flyTo([to.lat, to.lng], 16, { duration: 0.6 });
  }, [to, map]);
  return null;
}

export default function EquipmentMap({ items, selected, onSelect }: { items: DemoEquipment[]; selected: DemoEquipment | null; onSelect: (id: string) => void }) {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.getAttribute('data-theme') === 'light'), []);
  return (
    <MapContainer center={[-29.8, 30.98]} zoom={11} style={{ height: '100%', width: '100%' }} zoomControl={false} attributionControl={false}>
      <MapBasemap light={light} />
      <InvalidateOnResize />
      <Fly to={selected} />
      {items.map((e) => (
        <Marker key={e.id} position={[e.lat, e.lng]} icon={beaconIcon({ indoor: e.indoor, lowBattery: e.battery < 50, label: e.name })} eventHandlers={{ click: () => onSelect(e.id) }}>
          <Tooltip direction="top" offset={[0, -18]}>
            {e.name} · ±{e.accuracyM} m
          </Tooltip>
        </Marker>
      ))}
      {selected ? <Circle center={[selected.lat, selected.lng]} radius={Math.max(20, selected.accuracyM * 6)} pathOptions={{ color: '#34d399', weight: 1, fillOpacity: 0.12 }} /> : null}
    </MapContainer>
  );
}

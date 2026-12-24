'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PortalBasemap } from '@/components/portal/PortalBasemap';
import type { BasemapStyle } from '@/components/maps/BasemapSwitcher';

export type TechMapJob = {
  id: string;
  siteName: string;
  address: string;
  jobType: string;
  status: 'pending' | 'in_progress' | 'done';
  lat: number;
  lng: number;
};

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function techPinIcon() {
  return L.divIcon({
    className: 'fmap-pin-wrap',
    html: '<span class="fmap-pin fmap-pin--officer"><i class="fmap-pin__pulse"></i><b>YOU</b></span>',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function jobPinIcon(job: TechMapJob, selected: boolean) {
  const glyph = job.status === 'done' ? '✓' : job.status === 'in_progress' ? '●' : '•';
  return L.divIcon({
    className: 'fmap-pin-wrap',
    html: `<span class="fmap-job fmap-job--${job.status}${selected ? ' is-selected' : ''}"><b>${glyph}</b><em>${esc(job.siteName)}</em></span>`,
    iconSize: [44, 54],
    iconAnchor: [22, 20],
  });
}

function CameraFit({
  techPos,
  targetPos,
  focusNonce,
}: {
  techPos: { lat: number; lng: number };
  targetPos: { lat: number; lng: number } | null;
  focusNonce: number;
}) {
  const map = useMap();
  useEffect(() => {
    try {
      if (targetPos) {
        const bounds = L.latLngBounds([
          [techPos.lat, techPos.lng],
          [targetPos.lat, targetPos.lng],
        ]);
        map.fitBounds(bounds, { paddingTopLeft: [40, 110], paddingBottomRight: [40, 260], maxZoom: 15, animate: true });
      } else {
        map.setView([techPos.lat, techPos.lng], 15, { animate: true });
      }
    } catch {
      /* ignore */
    }
  }, [map, techPos.lat, techPos.lng, targetPos?.lat, targetPos?.lng, focusNonce]);
  return null;
}

export default function TechLiveMapCanvas({
  techPos,
  jobs,
  selectedJob,
  mapStyle,
  focusNonce,
  onPickJob,
}: {
  techPos: { lat: number; lng: number };
  jobs: TechMapJob[];
  selectedJob: TechMapJob | null;
  mapStyle: BasemapStyle;
  focusNonce: number;
  onPickJob: (j: TechMapJob) => void;
}) {
  const target = selectedJob ? { lat: selectedJob.lat, lng: selectedJob.lng } : null;
  return (
    <MapContainer
      center={[techPos.lat, techPos.lng]}
      zoom={14}
      scrollWheelZoom
      zoomControl={false}
      className="portal-live-map leaflet-map"
    >
      <PortalBasemap key={mapStyle} style={mapStyle} />
      <CameraFit techPos={techPos} targetPos={target} focusNonce={focusNonce} />

      {target ? (
        <Polyline
          positions={[
            [techPos.lat, techPos.lng],
            [target.lat, target.lng],
          ]}
          pathOptions={{ color: '#0a84ff', weight: 4, opacity: 0.9, dashArray: '8 6', lineCap: 'round' }}
          interactive={false}
        />
      ) : null}

      {jobs.map((j) => (
        <Marker
          key={j.id}
          position={[j.lat, j.lng]}
          icon={jobPinIcon(j, selectedJob?.id === j.id)}
          zIndexOffset={selectedJob?.id === j.id ? 500 : 150}
          eventHandlers={{ click: () => onPickJob(j) }}
        />
      ))}

      <Marker position={[techPos.lat, techPos.lng]} icon={techPinIcon()} zIndexOffset={700} />
    </MapContainer>
  );
}

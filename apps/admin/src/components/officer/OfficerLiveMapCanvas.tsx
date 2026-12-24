'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PortalBasemap } from '@/components/portal/PortalBasemap';
import type { BasemapStyle } from '@/components/maps/BasemapSwitcher';
import type { LivePanicRecord } from '@/lib/live-panic-store';

export type PatrolCheckpoint = {
  id: string;
  order: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
};

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function officerPinIcon() {
  return L.divIcon({
    className: 'fmap-pin-wrap',
    html: '<span class="fmap-pin fmap-pin--officer"><i class="fmap-pin__pulse"></i><b>YOU</b></span>',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function checkpointIcon(cp: PatrolCheckpoint, state: 'done' | 'next' | 'pending') {
  const badge = state === 'done' ? '✓' : String(cp.order);
  return L.divIcon({
    className: 'fmap-pin-wrap',
    html: `<span class="fmap-cp fmap-cp--${state}"><b>${badge}</b><em>${esc(cp.name)}</em></span>`,
    iconSize: [44, 54],
    iconAnchor: [22, 20],
  });
}

function panicTargetIcon(kind: 'phone' | 'vehicle', label: string, sub?: string) {
  const glyph =
    kind === 'phone'
      ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18h2"/></svg>'
      : '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3Z"/></svg>';
  return L.divIcon({
    className: 'fmap-pin-wrap',
    html: `<span class="fmap-panic"><i class="fmap-panic__pulse"></i><b>${glyph}</b><em>${esc(label)}${sub ? ` · ${esc(sub)}` : ''}</em></span>`,
    iconSize: [48, 60],
    iconAnchor: [24, 22],
  });
}

function CameraFit({
  officerPos,
  targetPos,
  focusNonce,
}: {
  officerPos: { lat: number; lng: number };
  targetPos: { lat: number; lng: number } | null;
  focusNonce: number;
}) {
  const map = useMap();
  useEffect(() => {
    try {
      if (targetPos) {
        const bounds = L.latLngBounds([
          [officerPos.lat, officerPos.lng],
          [targetPos.lat, targetPos.lng],
        ]);
        map.fitBounds(bounds, { paddingTopLeft: [40, 110], paddingBottomRight: [40, 260], maxZoom: 15, animate: true });
      } else {
        map.setView([officerPos.lat, officerPos.lng], 15, { animate: true });
      }
    } catch {
      /* ignore */
    }
  }, [map, officerPos.lat, officerPos.lng, targetPos?.lat, targetPos?.lng, focusNonce]);
  return null;
}

export default function OfficerLiveMapCanvas({
  officerPos,
  onShift,
  checkpoints,
  completedIds,
  nextCheckpoint,
  activeDispatch,
  mapStyle,
  focusNonce,
  onPickCheckpoint,
}: {
  officerPos: { lat: number; lng: number };
  onShift: boolean;
  checkpoints: PatrolCheckpoint[];
  completedIds: string[];
  nextCheckpoint: PatrolCheckpoint | null;
  activeDispatch: LivePanicRecord | null;
  mapStyle: BasemapStyle;
  focusNonce: number;
  onPickCheckpoint: (cp: PatrolCheckpoint) => void;
}) {
  const panicTarget =
    activeDispatch && activeDispatch.officerStatus !== 'PENDING'
      ? { lat: activeDispatch.phoneLat, lng: activeDispatch.phoneLng }
      : null;
  const routeTarget = panicTarget ?? (onShift && nextCheckpoint ? { lat: nextCheckpoint.lat, lng: nextCheckpoint.lng } : null);

  return (
    <MapContainer
      center={[officerPos.lat, officerPos.lng]}
      zoom={15}
      scrollWheelZoom
      zoomControl={false}
      className="portal-live-map leaflet-map"
    >
      <PortalBasemap key={mapStyle} style={mapStyle} />
      <CameraFit officerPos={officerPos} targetPos={routeTarget} focusNonce={focusNonce} />

      {/* Route polyline: red to accepted panic target, or green to closest patrol checkpoint during shift */}
      {routeTarget ? (
        <Polyline
          positions={[
            [officerPos.lat, officerPos.lng],
            [routeTarget.lat, routeTarget.lng],
          ]}
          pathOptions={{
            color: panicTarget ? '#ef4444' : '#22c55e',
            weight: 4,
            opacity: 0.92,
            dashArray: panicTarget ? undefined : '8 6',
            lineCap: 'round',
          }}
          interactive={false}
        />
      ) : null}

      {/* Patrol checkpoints — ONLY shown during active shifts */}
      {onShift
        ? checkpoints.map((cp) => {
            const done = completedIds.includes(cp.id);
            const state = done ? 'done' : nextCheckpoint?.id === cp.id ? 'next' : 'pending';
            return (
              <Marker
                key={cp.id}
                position={[cp.lat, cp.lng]}
                icon={checkpointIcon(cp, state)}
                zIndexOffset={state === 'next' ? 400 : 150}
                eventHandlers={{ click: () => onPickCheckpoint(cp) }}
              />
            );
          })
        : null}

      {/* Accepted confirmed panic: live moving client phone + live moving client vehicle */}
      {activeDispatch && activeDispatch.officerStatus !== 'PENDING' ? (
        <>
          <Marker
            position={[activeDispatch.phoneLat, activeDispatch.phoneLng]}
            icon={panicTargetIcon('phone', `${activeDispatch.clientName} · Phone`)}
            zIndexOffset={900}
          />
          <Marker
            position={[activeDispatch.vehicleLat, activeDispatch.vehicleLng]}
            icon={panicTargetIcon(
              'vehicle',
              activeDispatch.vehicleName,
              activeDispatch.immobilised ? 'Immobilised' : `${Math.round(activeDispatch.vehicleSpeedKph)} km/h`,
            )}
            zIndexOffset={850}
          />
        </>
      ) : null}

      {/* Officer's live location */}
      <Marker position={[officerPos.lat, officerPos.lng]} icon={officerPinIcon()} zIndexOffset={700} />
    </MapContainer>
  );
}

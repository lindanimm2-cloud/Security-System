'use client';

import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polyline,
  ScaleControl,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.markercluster';
import { MapBasemap } from './MapBasemap';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  MapClient,
  MapCommandData,
  MapIncident,
  MapOfficer,
  MapProperty,
  MapVehicle,
  MarkerVisibility,
} from './map-types';
import {
  clientIcon,
  incidentIcon,
  officerIcon,
  fleetIcon,
  vehicleIcon,
  clusterCountIcon,
} from './map-icons';
import { AnimatedMarker } from './AnimatedMarker';
import {
  ClientPopup,
  FleetVehiclePopup,
  IncidentPopup,
  OfficerPopup,
  PropertyPopup,
} from './MapPopups';
import type { IncidentQuickAction } from './IncidentQuickPopup';
import { MapOverlapPicker, type OverlapPinOption } from './MapOverlapPicker';
import { overlapGroupKey, spreadOverlappingMarkers } from './spread-overlapping-markers';
import { safeSetView } from './safe-map-move';
import type { VehicleRemoteAction } from '@/lib/vehicle-remote';
import { houseMarkerIcon, houseTone } from './house-marker';
import { BasemapSwitcher, useBasemapStyle } from './BasemapSwitcher';
import { GLYPH, MARKER_LEGEND, TONE_COLOR, dominantTone, type MarkerTone } from './map-icons';
import { HOUSE_STATUS_META, houseStatusFrom, type HouseStatus } from '@/lib/nexus-demo/places';

function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const HOUSE_LEGEND: HouseStatus[] = ['armed', 'stay', 'disarmed', 'alarm', 'panic', 'offline'];

type CommandCentreMapProps = {
  data: MapCommandData;
  visibility: MarkerVisibility;
  selectedIncidentId?: string | null;
  followIncidentId?: string | null;
  flyTo?: { lat: number; lng: number; zoom?: number } | null;
  returnToOverview?: number;
  replayProgress?: number;
  theftRecoveryFocusId?: string | null;
  onSelectIncident?: (id: string) => void;
  onDispatchAssigned?: () => void;
  onVehicleRemote?: (vehicleId: string, action: VehicleRemoteAction) => void | Promise<void>;
  /** Top popup shortcuts → open the matching tab in the bottom incident command panel. */
  onIncidentAction?: (incidentId: string, action: IncidentQuickAction) => void;
  /** Keep focused targets this many px above centre (room for the popup above and the sheet below). */
  focusOffsetY?: number;
  /** Fired when an operator clicks a client / officer / vehicle / fleet pin (pin id e.g. `fleet-abc`). */
  onSelectPin?: (pinId: string) => void;
  /** CCTV sites for the cameras layer (from the existing surveillance data). */
  cameraSites?: { id: string; lat: number; lng: number; count: number; online: number; selected?: boolean; near?: boolean }[];
  onSelectCameraSite?: (siteId: string) => void;
  /** Dark floating name label above the selected asset (portal Live style). */
  selectedLabel?: { lat: number; lng: number; label: string } | null;
};

type MapPinPayload = {
  key: string;
  pinId: string;
  groupKey: string;
  kind: string;
  label: string;
  lat: number;
  lng: number;
  icon: L.DivIcon;
  html: string;
  /** Changes when the icon should be swapped on an existing marker (e.g. alarm status). */
  iconKey?: string;
};

/** Centre that places `lat,lng` `offsetY` px above the map centre (keeps it clear of the bottom sheet). */
function offsetCentre(map: L.Map, lat: number, lng: number, zoom: number, offsetY: number) {
  if (!offsetY) return { lat, lng };
  try {
    const p = map.project(L.latLng(lat, lng), zoom).add(L.point(0, offsetY));
    const c = map.unproject(p, zoom);
    return { lat: c.lat, lng: c.lng };
  } catch {
    return { lat, lng };
  }
}

function FlyToTarget({
  target,
  offsetY = 0,
}: {
  target: { lat: number; lng: number; zoom?: number } | null;
  offsetY?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const zoom = target.zoom ?? 16;
    const at = () => offsetCentre(map, target.lat, target.lng, zoom, offsetY);
    if (safeSetView(map, at().lat, at().lng, zoom)) return;
    const retry = () => safeSetView(map, at().lat, at().lng, zoom);
    map.on('resize', retry);
    const id = window.setTimeout(retry, 250);
    return () => {
      map.off('resize', retry);
      window.clearTimeout(id);
    };
  }, [target, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function ReturnToOverview({
  trigger,
  points,
}: {
  trigger: number;
  points: [number, number][];
}) {
  const map = useMap();
  useEffect(() => {
    if (trigger <= 0 || points.length === 0) return;
    if (points.length === 1) {
      map.flyTo(points[0], 12, { duration: 1 });
      return;
    }
    map.flyToBounds(points, { padding: [56, 56], maxZoom: 13, duration: 1.2 });
  }, [trigger, map, points]);
  return null;
}

function FollowIncident({
  incident,
  enabled,
  offsetY = 0,
}: {
  incident: MapIncident | null;
  enabled: boolean;
  offsetY?: number;
}) {
  const map = useMap();
  const lastPanRef = useRef<{ lat: number; lng: number; at: number } | null>(null);

  useEffect(() => {
    if (!enabled || !incident) return;
    const now = Date.now();
    const last = lastPanRef.current;
    const moved =
      !last ||
      Math.abs(incident.lat - last.lat) > 0.001 ||
      Math.abs(incident.lng - last.lng) > 0.001;
    if (last && now - last.at < 4000 && !moved) return;
    const c = offsetCentre(map, incident.lat, incident.lng, map.getZoom(), offsetY);
    map.panTo([c.lat, c.lng], { animate: true, duration: 0.5 });
    lastPanRef.current = { lat: incident.lat, lng: incident.lng, at: now };
  }, [enabled, incident?.lat, incident?.lng, map, incident]);

  return null;
}

function ClusterLayer({
  pins,
  spreadPositions,
  popupOpenersRef,
  onOverlapHover,
  onOverlapLeave,
  onSelectPin,
}: {
  pins: MapPinPayload[];
  spreadPositions: Map<string, { lat: number; lng: number }>;
  popupOpenersRef: React.MutableRefObject<Map<string, () => void>>;
  onOverlapHover: (groupKey: string, anchor: L.LatLng, options: OverlapPinOption[]) => void;
  onOverlapLeave: () => void;
  onSelectPin?: (pinId: string) => void;
}) {
  const map = useMap();
  const onSelectPinRef = useRef(onSelectPin);
  onSelectPinRef.current = onSelectPin;
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!clusterRef.current) {
      clusterRef.current = L.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 36,
        spiderfyOnMaxZoom: true,
        disableClusteringAtZoom: 16,
        chunkedLoading: true,
        iconCreateFunction: (cluster) =>
          clusterCountIcon(
            cluster.getChildCount(),
            dominantTone((cluster as unknown as { getAllChildMarkers: () => L.Marker[] }).getAllChildMarkers().map((m: L.Marker) => (m.options.icon?.options as { mtTone?: MarkerTone } | undefined)?.mtTone)),
          ),
      } as L.MarkerClusterGroupOptions);
      map.addLayer(clusterRef.current);
    }
    return () => {
      markersRef.current.clear();
      if (clusterRef.current) {
        map.removeLayer(clusterRef.current);
        clusterRef.current = null;
      }
    };
  }, [map]);

  useEffect(() => {
    const cluster = clusterRef.current;
    if (!cluster) return;

    const nextKeys = new Set(pins.map((p) => p.key));
    for (const [key, marker] of markersRef.current) {
      if (!nextKeys.has(key)) {
        cluster.removeLayer(marker);
        markersRef.current.delete(key);
        popupOpenersRef.current.delete(key);
      }
    }

    const groups = new Map<string, OverlapPinOption[]>();

    pins.forEach((pin) => {
      const display = spreadPositions.get(pin.pinId) ?? { lat: pin.lat, lng: pin.lng };
      const existing = markersRef.current.get(pin.key);

      // Pins without popup html (client vehicles) go straight to the selection flow.
      const openPopup = pin.html
        ? () => {
            markersRef.current.get(pin.key)?.openPopup();
          }
        : () => onSelectPinRef.current?.(pin.pinId);

      const option: OverlapPinOption = {
        key: pin.key,
        label: pin.label,
        kind: pin.kind,
        onSelect: openPopup,
      };

      const group = groups.get(pin.groupKey) ?? [];
      group.push(option);
      groups.set(pin.groupKey, group);

      if (existing) {
        existing.setLatLng([display.lat, display.lng]);
        const prevKey = (existing.options as { iconKey?: string }).iconKey;
        if (pin.iconKey && prevKey !== pin.iconKey) {
          existing.setIcon(pin.icon);
          (existing.options as { iconKey?: string }).iconKey = pin.iconKey;
          if (pin.html) existing.setPopupContent(pin.html);
        }
        popupOpenersRef.current.set(pin.key, openPopup);
        return;
      }

      const marker = L.marker([display.lat, display.lng], {
        icon: pin.icon,
        riseOnHover: true,
        riseOffset: 1200,
      });
      (marker.options as { iconKey?: string }).iconKey = pin.iconKey;
      if (pin.kind === 'property') {
        marker.bindTooltip(pin.label, { direction: 'top', offset: [0, -26], className: 'hm-tooltip' });
      }
      if (pin.html) marker.bindPopup(pin.html, { maxWidth: 280, minWidth: 220, className: 'map-popup--compact' });
      popupOpenersRef.current.set(pin.key, openPopup);

      marker.on('mouseover', () => {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        const options = groups.get(pin.groupKey) ?? [option];
        if (options.length > 1) {
          onOverlapHover(pin.groupKey, marker.getLatLng(), options);
        }
      });

      marker.on('mouseout', () => {
        hideTimer.current = setTimeout(onOverlapLeave, 200);
      });

      marker.on('click', () => {
        onSelectPinRef.current?.(pin.pinId);
        // Always zoom in on the tapped marker (also when it was already selected).
        const target = marker.getLatLng();
        const z = Math.min(18, Math.max(map.getZoom() + 1, 16));
        if (map.getZoom() < z) map.flyTo(target, z, { duration: 0.6 });
        else map.panTo(target, { animate: true });
      });

      cluster.addLayer(marker);
      markersRef.current.set(pin.key, marker);
    });
  }, [pins, spreadPositions, popupOpenersRef, onOverlapHover, onOverlapLeave, map]);

  return null;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;',
  );
}

function trailSlice(trail: { lat: number; lng: number }[], progress: number) {
  if (trail.length < 2) return trail;
  const count = Math.max(2, Math.round(trail.length * progress));
  return trail.slice(0, count);
}

export default function CommandCentreMap({
  data,
  visibility,
  selectedIncidentId,
  followIncidentId,
  flyTo,
  returnToOverview = 0,
  replayProgress = 1,
  theftRecoveryFocusId,
  onSelectIncident,
  onDispatchAssigned,
  onVehicleRemote,
  onIncidentAction,
  focusOffsetY = 0,
  onSelectPin,
  cameraSites = [],
  onSelectCameraSite,
  selectedLabel,
}: CommandCentreMapProps) {
  const clients = data.clients ?? [];
  const officers = data.officers ?? [];
  const vehicles = data.vehicles ?? [];
  const properties = data.properties ?? [];
  const mapIncidents = data.incidents ?? [];
  const followIncident = mapIncidents.find((i) => i.id === followIncidentId) ?? null;
  const [overlapAnchor, setOverlapAnchor] = useState<L.LatLng | null>(null);
  const [overlapPins, setOverlapPins] = useState<OverlapPinOption[]>([]);
  const popupOpenersRef = useRef<Map<string, () => void>>(new Map());
  const [basemap, setBasemap] = useBasemapStyle();

  const { clusterPins, spreadSources, incidentPins, stolenPins } = useMemo(() => {
    const cluster: MapPinPayload[] = [];
    const spread: { id: string; lat: number; lng: number }[] = [];
    const incidents: MapPinPayload[] = [];
    const stolen: MapPinPayload[] = [];

    const addSpread = (pinId: string, lat: number, lng: number) => {
      spread.push({ id: pinId, lat, lng });
    };

    if (visibility.clients) {
      clients.forEach((c) => {
        const pinId = `client-${c.id}`;
        const groupKey = overlapGroupKey(c.lat, c.lng);
        addSpread(pinId, c.lat, c.lng);
        cluster.push({
          key: pinId,
          pinId,
          groupKey,
          kind: 'client',
          label: c.name,
          lat: c.lat,
          lng: c.lng,
          icon: clientIcon(c.clientType),
          html: renderToStaticMarkup(<ClientPopup client={c} />),
        });
      });
    }

    if (visibility.officers) {
      officers.forEach((o) => {
        const pinId = `officer-${o.id}`;
        const groupKey = overlapGroupKey(o.lat, o.lng);
        addSpread(pinId, o.lat, o.lng);
        cluster.push({
          key: pinId,
          pinId,
          groupKey,
          kind: 'officer',
          label: o.name,
          lat: o.lat,
          lng: o.lng,
          icon: officerIcon(o.officerType, o.avatarUrl),
          html: renderToStaticMarkup(<OfficerPopup officer={o} />),
        });
      });
    }

    if (visibility.fleet && data.fleet?.length) {
      data.fleet.forEach((v) => {
        const pinId = `fleet-${v.id}`;
        const groupKey = overlapGroupKey(v.lat, v.lng);
        addSpread(pinId, v.lat, v.lng);
        cluster.push({
          key: pinId,
          pinId,
          groupKey,
          kind: 'vehicle',
          label: v.callSign,
          lat: v.lat,
          lng: v.lng,
          icon: fleetIcon(v.vehicleType, v.crewCount),
          html: renderToStaticMarkup(<FleetVehiclePopup vehicle={v} />),
        });
      });
    }

    if (visibility.vehicles) {
      vehicles
        .filter((v) => v.vehicleType !== 'STOLEN')
        .forEach((v) => {
          const pinId = `vehicle-${v.id}`;
          const groupKey = overlapGroupKey(v.lat, v.lng);
          addSpread(pinId, v.lat, v.lng);
          cluster.push({
            key: pinId,
            pinId,
            groupKey,
            kind: 'vehicle',
            label: v.registration,
            lat: v.lat,
            lng: v.lng,
            icon: vehicleIcon(v.vehicleType),
            // Old vehicle detail popup removed: selection opens My Assets + bottom panel + camera dock.
            html: '',
          });
        });
    }

    if (visibility.properties) {
      properties.forEach((p) => {
        const pinId = `property-${p.id}`;
        const panic = mapIncidents.some(
          (i) =>
            /PANIC|SOS|DURESS/i.test(`${i.type} ${i.category}`) &&
            !/RESOLVED|CLOSED|CANCEL/i.test(i.status) &&
            metersBetween(i, p) < 350,
        );
        const houseStatus = houseStatusFrom(p.alarmStatus, { panic });
        const groupKey = overlapGroupKey(p.lat, p.lng);
        addSpread(pinId, p.lat, p.lng);
        cluster.push({
          key: pinId,
          pinId,
          groupKey,
          kind: 'property',
          label: p.name,
          lat: p.lat,
          lng: p.lng,
          icon: houseMarkerIcon({ status: houseStatus, label: p.name, showLabel: false }),
          iconKey: houseStatus,
          html:
            `<div class="hm-popup-status" style="--hm-c:${HOUSE_STATUS_META[houseStatus].color}"><i></i>${HOUSE_STATUS_META[houseStatus].label}</div>` +
            renderToStaticMarkup(<PropertyPopup property={p} />),
        });
      });
    }

    if (visibility.incidents) {
      mapIncidents.forEach((incident) => {
        const pinId = `incident-${incident.id}`;
        const groupKey = overlapGroupKey(incident.lat, incident.lng);
        addSpread(pinId, incident.lat, incident.lng);
        incidents.push({
          key: pinId,
          pinId,
          groupKey,
          kind: 'incident',
          label: incident.name,
          lat: incident.lat,
          lng: incident.lng,
          icon: incidentIcon(incident.category),
          html: renderToStaticMarkup(<IncidentPopup incident={incident} />),
        });
      });
    }

    if (visibility.vehicles) {
      vehicles
        .filter((v) => v.vehicleType === 'STOLEN')
        .forEach((v) => {
          const pinId = `stolen-${v.id}`;
          const groupKey = overlapGroupKey(v.lat, v.lng);
          addSpread(pinId, v.lat, v.lng);
          stolen.push({
            key: pinId,
            pinId,
            groupKey,
            kind: 'vehicle',
            label: `${v.registration} (stolen)`,
            lat: v.lat,
            lng: v.lng,
            icon: vehicleIcon('STOLEN'),
            // Old vehicle detail popup removed: selection opens My Assets + bottom panel + camera dock.
            html: '',
          });
        });
    }

    return {
      clusterPins: cluster,
      spreadSources: spread,
      incidentPins: incidents,
      stolenPins: stolen,
    };
  }, [clients, officers, vehicles, properties, mapIncidents, data.fleet, visibility]);

  const spreadPositions = useMemo(
    () => spreadOverlappingMarkers(spreadSources),
    [spreadSources],
  );

  const overlapGroups = useMemo(() => {
    const groups = new Map<string, OverlapPinOption[]>();
    const allPins = [...clusterPins, ...incidentPins, ...stolenPins];
    for (const pin of allPins) {
      const list = groups.get(pin.groupKey) ?? [];
      list.push({
        key: pin.key,
        label: pin.label,
        kind: pin.kind,
        onSelect: () => {
          if (pin.kind === 'incident') {
            onSelectIncident?.(pin.key.replace('incident-', ''));
          }
          popupOpenersRef.current.get(pin.key)?.();
        },
      });
      groups.set(pin.groupKey, list);
    }
    return groups;
  }, [clusterPins, incidentPins, stolenPins, onSelectIncident]);

  const handleOverlapHover = useMemo(
    () => (groupKey: string, anchor: L.LatLng, options: OverlapPinOption[]) => {
      setOverlapAnchor(anchor);
      setOverlapPins(options.length > 1 ? options : overlapGroups.get(groupKey) ?? options);
    },
    [overlapGroups],
  );

  const handleOverlapLeave = useMemo(
    () => () => {
      setOverlapAnchor(null);
      setOverlapPins([]);
    },
    [],
  );

  const overviewPoints = useMemo(() => {
    const pts: [number, number][] = [];
    spreadSources.forEach((s) => {
      const pos = spreadPositions.get(s.id) ?? { lat: s.lat, lng: s.lng };
      pts.push([pos.lat, pos.lng]);
    });
    return pts;
  }, [spreadSources, spreadPositions]);

  const stolenVehicles = vehicles.filter((v) => v.vehicleType === 'STOLEN');

  return (
    <div className={`command-map-container map-style--${basemap}`}>
      <BasemapSwitcher value={basemap} onChange={setBasemap} className="cr-map-basemap" align="right" />
      <MapContainer
        center={[data.center?.lat ?? -29.8587, data.center?.lng ?? 31.0218]}
        zoom={12}
        scrollWheelZoom
        zoomControl={false}
        className="command-map leaflet-map"
      >
        <MapBasemap light key={basemap} style={basemap} />

        <ZoomControl position="topright" />
        <ScaleControl position="bottomleft" imperial={false} />

        <FlyToTarget target={flyTo ?? null} offsetY={focusOffsetY} />
        <ReturnToOverview trigger={returnToOverview} points={overviewPoints} />
        <FollowIncident incident={followIncident} enabled={!!followIncidentId} offsetY={focusOffsetY} />

        <ClusterLayer
          pins={clusterPins}
          spreadPositions={spreadPositions}
          popupOpenersRef={popupOpenersRef}
          onOverlapHover={handleOverlapHover}
          onOverlapLeave={handleOverlapLeave}
          onSelectPin={onSelectPin}
        />

        {visibility.cameras
          ? cameraSites.map((c) => (
              <Marker
                key={`cam-${c.id}`}
                position={[c.lat, c.lng]}
                zIndexOffset={c.selected ? 1800 : c.near ? 1200 : 900}
                eventHandlers={{ click: () => onSelectCameraSite?.(c.id) }}
                title={`${c.count} camera${c.count === 1 ? '' : 's'} · ${c.online} online`}
                icon={L.divIcon({
                  className: 'cam-site-wrap',
                  html: `<span class="cam-site${c.selected ? ' is-selected' : c.near ? ' is-near' : ''}${c.online ? '' : ' is-off'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h12v10H3z"/><path d="m15 11 6-3v8l-6-3"/></svg><b>${c.count}</b></span>`,
                  iconSize: [40, 22],
                  // Pixel offset only: sits up-right of the site pin at the site's real coordinates.
                  iconAnchor: [-10, 34],
                })}
              />
            ))
          : null}

        {selectedLabel ? (
          <Marker
            position={[selectedLabel.lat, selectedLabel.lng]}
            interactive={false}
            keyboard={false}
            zIndexOffset={2000}
            icon={L.divIcon({
              className: 'mt-wrap mt-wrap--label',
              html: `<div class="mt mt--ok" style="--mt-s:36px"><span class="mt__label" style="pointer-events:none"><b>${escapeHtml(
                selectedLabel.label,
              )}</b></span></div>`,
              iconSize: [52, 52],
              iconAnchor: [26, 26],
            })}
          />
        ) : null}

        <div className="mt-legend cr-map-legend" aria-label="Map legend">
          {MARKER_LEGEND.map((k) => (
            <span key={k.label} style={{ ['--mt-c' as string]: TONE_COLOR[k.tone] }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: GLYPH[k.glyph] }} />
              {k.label}
            </span>
          ))}
          {visibility.properties && properties.length > 0 ? (
            <>
              <span className="mt-legend__sep" aria-hidden />
              {HOUSE_LEGEND.map((k) => (
                <span key={k} style={{ ['--mt-c' as string]: TONE_COLOR[houseTone(k)] }}>
                  <i />
                  {HOUSE_STATUS_META[k].label}
                </span>
              ))}
            </>
          ) : null}
        </div>

        <MapOverlapPicker
          pins={overlapPins}
          anchor={overlapAnchor}
          onClose={handleOverlapLeave}
        />

        {visibility.trails &&
          mapIncidents.map((incident) => {
            if ((incident.trail?.length ?? 0) < 2) return null;
            const active =
              incident.category === 'THEFT_RECOVERY' ||
              incident.category === 'PANIC' ||
              incident.category === 'SILENT_PANIC' ||
              ['ACTIVE', 'DISPATCHED', 'EN_ROUTE', 'ON_SCENE'].includes(incident.status);
            if (!active) return null;
            const points = trailSlice(incident.trail, replayProgress).map(
              (p) => [p.lat, p.lng] as [number, number],
            );
            const highlighted = incident.id === selectedIncidentId;
            return (
              <Polyline
                key={`trail-${incident.id}`}
                positions={points}
                pathOptions={{
                  color: highlighted ? '#ef4444' : '#f59e0b',
                  weight: highlighted ? 4 : 2,
                  opacity: 0.85,
                  dashArray: incident.category === 'THEFT_RECOVERY' ? undefined : '6 8',
                }}
              />
            );
          })}

        {visibility.incidents &&
          mapIncidents.map((incident) => {
            const pinId = `incident-${incident.id}`;
            const pin = incidentPins.find((p) => p.pinId === pinId);
            if (!pin) return null;
            const position = spreadPositions.get(pinId) ?? { lat: incident.lat, lng: incident.lng };
            const groupOptions = overlapGroups.get(pin.groupKey) ?? [];

            return (
              <AnimatedMarker
                key={pinId}
                position={position}
                icon={incidentIcon(incident.category, { selected: incident.id === selectedIncidentId })}
                selected={incident.id === selectedIncidentId}
                riseOnHover
                overlapGroupSize={groupOptions.length}
                onOverlapHover={() => {
                  if (groupOptions.length > 1) {
                    handleOverlapHover(
                      pin.groupKey,
                      L.latLng(position.lat, position.lng),
                      groupOptions,
                    );
                  }
                }}
                onOverlapLeave={handleOverlapLeave}
                markerRef={(marker) => {
                  if (marker) {
                    popupOpenersRef.current.set(pinId, () => marker.openPopup());
                  } else {
                    popupOpenersRef.current.delete(pinId);
                  }
                }}
                onSelect={() => onSelectIncident?.(incident.id)}
              >
                <IncidentPopup incident={incident} data={data} onAction={onIncidentAction} onDispatchAssigned={onDispatchAssigned} />
              </AnimatedMarker>
            );
          })}

        {visibility.vehicles &&
          stolenVehicles.map((vehicle) => {
            const pinId = `stolen-${vehicle.id}`;
            const pin = stolenPins.find((p) => p.pinId === pinId);
            if (!pin) return null;
            const position = spreadPositions.get(pinId) ?? { lat: vehicle.lat, lng: vehicle.lng };
            const groupOptions = overlapGroups.get(pin.groupKey) ?? [];

            return (
              <AnimatedMarker
                key={pinId}
                position={position}
                icon={vehicleIcon('STOLEN', { selected: theftRecoveryFocusId === vehicle.id })}
                selected={theftRecoveryFocusId === vehicle.id}
                riseOnHover
                popupMaxWidth={320}
                overlapGroupSize={groupOptions.length}
                onOverlapHover={() => {
                  if (groupOptions.length > 1) {
                    handleOverlapHover(
                      pin.groupKey,
                      L.latLng(position.lat, position.lng),
                      groupOptions,
                    );
                  }
                }}
                onOverlapLeave={handleOverlapLeave}
                markerRef={(marker) => {
                  if (marker) {
                    popupOpenersRef.current.set(pinId, () => marker.openPopup());
                  } else {
                    popupOpenersRef.current.delete(pinId);
                  }
                }}
                onSelect={() => onSelectPin?.(pinId)}
              >
              </AnimatedMarker>
            );
          })}

      </MapContainer>
    </div>
  );
}

'use client';

import { ErrorAlert } from '@/components/ErrorAlert';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { CallActions, DispatchLineButton } from '@/components/calls/CallActions';
import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { NotificationCenter } from '@/components/control-room/NotificationCenter';
import { OPS_OPEN_NAV_EVENT } from '@/components/ControlRoomShell';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { OpsMenuDropdown } from '@/components/ops/OpsMenuDropdown';
import {
  type IncidentCategory,
  type MapCommandData,
  type MapIncident,
} from '@/components/maps/map-types';

function normalizeSocketIncident(
  raw: Partial<MapIncident> & {
    id: string;
    type: string;
    priority: string;
    status: string;
    name: string;
    lat: number;
    lng: number;
    address: string | null;
  },
): MapIncident {
  let category: IncidentCategory = 'SUSPICIOUS';
  if (raw.category) category = raw.category as IncidentCategory;
  else if (raw.type === 'PANIC') category = raw.isSilent ? 'SILENT_PANIC' : 'PANIC';
  else if (raw.type === 'THEFT') category = 'THEFT_RECOVERY';
  else if (raw.type === 'MEDICAL') category = 'MEDICAL';
  else if (raw.type === 'FIRE') category = 'FIRE';

  return {
    id: raw.id,
    category,
    type: raw.type,
    priority: raw.priority,
    status: raw.status,
    name: raw.name,
    clientUserId: raw.clientUserId,
    clientPhone: raw.clientPhone,
    lat: raw.lat,
    lng: raw.lng,
    address: raw.address,
    isSilent: raw.isSilent ?? false,
    createdAt: raw.createdAt ?? new Date().toISOString(),
    assignedOfficer: raw.assignedOfficer ?? null,
    nearestUnitKm: raw.nearestUnitKm ?? null,
    nearestUnitEta: raw.nearestUnitEta ?? null,
    vehicleId: raw.vehicleId ?? null,
    trail: raw.trail ?? [],
  };
}
import { useApi } from '@/hooks/useApi';
import { adminApi, type ApiResponse } from '@/lib/api-client';
import { getSession } from '@/lib/auth';
import { setActiveIncidentId } from '@/lib/dispatch-context';
import { maskMapDataForScreenshot } from '@/lib/map-screenshot';
import { DispatchMenuButton } from '@/components/control-room/DispatchMenuButton';
import { IncidentDetailsMenu } from '@/components/control-room/IncidentDetailsMenu';
import {
  CommandAssetsPanel,
  type CommandAssetSelection,
} from '@/components/maps/CommandAssetsPanel';
import { demoTelemetryFor } from '@/lib/demo-telemetry';
import { AssetInlineTools, incidentsForAsset } from '@/components/maps/AssetInlineTools';
import type { IncidentTab } from '@/components/control-room/IncidentCommandPanel';
import { useOpsResources } from '@/hooks/useOpsResources';
import { MapLayersMenu, useMapLayerVisibility } from '@/components/maps/MapLayersMenu';
import { CAMERA_DOCK_EVENT, CameraDock, type CameraDockContext, type DockCam } from '@/components/maps/CameraDock';
import {
  ControlRoomLiveSheet,
  liveSelectionChip,
  liveSelectionPoint,
  resolveLiveSelection,
} from '@/components/control-room/ControlRoomLiveSheet';
import { CONTROL_ROOM_LINE } from '@/lib/control-room-line';
import { CONTROL_ROOM_ROUTES } from '@/lib/control-room-routes';
import { getSocketUrl } from '@/lib/socket';
import { isDemoMode, shouldBackgroundPoll } from '@/lib/demo/is-demo-mode';
import {
  subscribeVehicleFocus,
  type VehicleRemoteAction,
} from '@/lib/vehicle-remote';

const CommandCentreMap = dynamic(() => import('@/components/maps/CommandCentreMap'), {
  ssr: false,
  loading: () => <LoadingSpinner label="Loading command centre map..." fullScreen />,
});

type PositionUpdate = {
  entityType: 'client' | 'officer' | 'vehicle' | 'fleet';
  id: string;
  lat: number;
  lng: number;
};

export default function MapPage() {
  return (
    <ControlRoomLayout title="Live Operations Map">
      <Suspense fallback={<LoadingSpinner label="Loading command centre map..." fullScreen />}>
        <MapContent />
      </Suspense>
    </ControlRoomLayout>
  );
}

function MapContent() {
  const searchParams = useSearchParams();
  const { data, loading, error, reload } = useApi(
    () => adminApi.get<ApiResponse<MapCommandData>>('/control-room/map'),
    [],
  );

  const [rawMapData, setRawMapData] = useState<MapCommandData | null>(null);
  const mapData = useMemo(
    () => (rawMapData ? maskMapDataForScreenshot(rawMapData) : null),
    [rawMapData],
  );
  const [visibility, setVisibility] = useMapLayerVisibility();
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [followIncidentId, setFollowIncidentId] = useState<string | null>(null);
  const [theftRecoveryMode, setTheftRecoveryMode] = useState(false);
  const [theftFocusId, setTheftFocusId] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [overviewTrigger, setOverviewTrigger] = useState(0);
  const [replayProgress, setReplayProgress] = useState(1);
  const [replayActive, setReplayActive] = useState(false);
  const [search, setSearch] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!data?.data) return;
    const next = data.data;
    setRawMapData({
      ...next,
      vehicles: next.vehicles.map((v) => {
        const t = demoTelemetryFor(v.id, v.speed);
        return {
          ...v,
          telemetry: v.telemetry ?? {
            fuelPct: t.fuelPct,
            odoKm: t.odoKm,
            engineHours: t.engineHours,
            voltage: t.voltage,
            satellites: t.satellites,
            headingDeg: t.headingDeg,
            altitudeM: t.altitudeM,
          },
        };
      }),
      fleet: (next.fleet ?? []).map((v) => {
        const t = demoTelemetryFor(v.id, v.speed);
        return {
          ...v,
          telemetry: v.telemetry ?? {
            fuelPct: t.fuelPct,
            odoKm: t.odoKm,
            engineHours: t.engineHours,
            voltage: t.voltage,
            satellites: t.satellites,
            headingDeg: t.headingDeg,
            altitudeM: t.altitudeM,
          },
        };
      }),
    });
  }, [data]);

  const [selectedAsset, setSelectedAsset] = useState<CommandAssetSelection | null>(null);
  const [incidentsOpen, setIncidentsOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);

  useEffect(() => {
    // Wide desks open the floating asset list by default; phones keep the map clear.
    if (window.matchMedia('(min-width: 1100px)').matches) setAssetsOpen(true);
  }, []);

  const resources = useOpsResources();
  // Camera dock (replaces camera popups): follows the shared selection, or a clicked camera site.
  const [dockHidden, setDockHidden] = useState(false);
  /** Map-marker clicks show the command panel docked in place of the My Assets column. */
  const [panelDocked, setPanelDocked] = useState(false);
  const [dockMin, setDockMin] = useState(false);
  const [camSiteId, setCamSiteId] = useState<string | null>(null);
  const [dockCams, setDockCams] = useState<DockCam[]>([]);
  const lastDockKey = useRef('');
  useEffect(() => {
    const open = () => {
      setDockHidden(false);
      setDockMin(false);
    };
    window.addEventListener(CAMERA_DOCK_EVENT, open);
    return () => window.removeEventListener(CAMERA_DOCK_EVENT, open);
  }, []);
  useEffect(() => {
    if (!panelDocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement | null)?.closest('input, textarea, [role="dialog"], [role="alertdialog"]')) return;
      setSelectedIncidentId(null);
      setFollowIncidentId(null);
      setSelectedAsset(null);
      setPanelDocked(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelDocked]);
  // Room for the quick popup above a focused marker and the command sheet below it.
  const [focusOffset, setFocusOffset] = useState(0);
  useEffect(() => {
    const calc = () => {
      const H = window.innerHeight;
      const sheetTop = H - 58 - Math.min(400, 0.78 * H);
      const desired = window.innerWidth <= 700 ? sheetTop - 30 : Math.max(320, Math.min(sheetTop - 50, H / 2));
      setFocusOffset(Math.max(0, Math.round(H / 2 - desired)));
    };
    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  }, []);
  const [incidentTab, setIncidentTab] = useState<IncidentTab>('response');
  const mapDataRef = useRef<MapCommandData | null>(null);
  mapDataRef.current = mapData;

  /** Shared context: the incident's linked vehicle becomes the selected (expanded) asset. */
  const linkedVehicleAsset = useCallback((incident: MapIncident): CommandAssetSelection | null => {
    if (!incident.vehicleId) return null;
    const v = mapDataRef.current?.vehicles.find((x) => x.id === incident.vehicleId);
    return v ? { kind: 'vehicle', id: v.id, lat: v.lat, lng: v.lng, label: `${v.make} ${v.model}`.trim() || v.registration } : null;
  }, []);

  const selectIncident = useCallback(
    (incident: MapIncident, opts?: { tab?: IncidentTab; fly?: boolean }) => {
      setSelectedIncidentId((prev) => {
        if (prev !== incident.id || opts?.tab) setIncidentTab(opts?.tab ?? 'response');
        return incident.id;
      });
      setFollowIncidentId(incident.id);
      setCamSiteId(null);
      setSelectedAsset(linkedVehicleAsset(incident));
      if (opts?.fly !== false) setFlyTo({ lat: incident.lat, lng: incident.lng, zoom: 16 });
      setActiveIncidentId(incident.id);
      setIncidentsOpen(false);
    },
    [linkedVehicleAsset],
  );

  /** Shared context: an asset with an active incident also selects (highlights) that incident. */
  const selectAsset = useCallback((asset: CommandAssetSelection) => {
    setCamSiteId(null);
    setSelectedAsset(asset);
    const data = mapDataRef.current;
    const incident = data ? incidentsForAsset(data, asset)[0] ?? null : null;
    setSelectedIncidentId((prev) => {
      if (incident && prev !== incident.id) setIncidentTab('response');
      return incident?.id ?? null;
    });
    setFollowIncidentId(null);
    if (incident) setActiveIncidentId(incident.id);
    setFlyTo({ lat: asset.lat, lng: asset.lng, zoom: 16 });
  }, []);

  /** Map pin click (client / officer / vehicle / fleet) → show it in the floating bottom card. */
  const selectPin = useCallback(
    (pinId: string) => {
      if (!mapData) return;
      const dash = pinId.indexOf('-');
      const prefix = pinId.slice(0, dash);
      const id = pinId.slice(dash + 1);
      let next: CommandAssetSelection | null = null;
      if (prefix === 'client') {
        const c = mapData.clients.find((x) => x.id === id);
        if (c) next = { kind: 'client', id, lat: c.lat, lng: c.lng, label: c.name };
      } else if (prefix === 'officer') {
        const o = mapData.officers.find((x) => x.id === id);
        if (o) next = { kind: 'officer', id, lat: o.lat, lng: o.lng, label: o.name };
      } else if (prefix === 'fleet') {
        const v = mapData.fleet?.find((x) => x.id === id);
        if (v) next = { kind: 'fleet', id, lat: v.lat, lng: v.lng, label: v.callSign || v.registration };
      } else if (prefix === 'vehicle' || prefix === 'stolen') {
        const v = mapData.vehicles.find((x) => x.id === id);
        if (v) next = { kind: 'vehicle', id, lat: v.lat, lng: v.lng, label: `${v.make} ${v.model}`.trim() };
      }
      if (!next) return;
      setCamSiteId(null);
      setSelectedAsset(next);
      const incident = incidentsForAsset(mapData, next)[0] ?? null;
      setSelectedIncidentId(incident?.id ?? null);
      if (incident) setIncidentTab('response');
      setFollowIncidentId(null);
    },
    [mapData],
  );

  useEffect(() => {
    if (!mapData) return;
    const incidentParam = searchParams.get('incident');
    if (incidentParam) {
      const incident = mapData.incidents.find((i) => i.id === incidentParam);
      if (incident) selectIncident(incident);
      return;
    }
    const vehicleParam = searchParams.get('vehicle');
    if (vehicleParam) {
      const vehicle =
        mapData.vehicles.find((v) => v.id === vehicleParam) ||
        mapData.fleet?.find((v) => v.id === vehicleParam);
      if (vehicle) {
        setFlyTo({ lat: vehicle.lat, lng: vehicle.lng, zoom: 16 });
        return;
      }
    }
    const siteParam = searchParams.get('site');
    if (siteParam) {
      const property = mapData.properties.find((p) => p.id === siteParam);
      if (property) {
        setFlyTo({ lat: property.lat, lng: property.lng, zoom: 17 });
        return;
      }
    }
    const focus = searchParams.get('focus');
    if (focus === 'users' && mapData.clients[0]) {
      setFlyTo({ lat: mapData.clients[0].lat, lng: mapData.clients[0].lng, zoom: 14 });
    } else if (focus === 'officers' && mapData.officers[0]) {
      setFlyTo({ lat: mapData.officers[0].lat, lng: mapData.officers[0].lng, zoom: 14 });
    } else if (focus === 'incidents' && mapData.incidents[0]) {
      selectIncident(mapData.incidents[0]);
    }
  }, [searchParams, mapData, selectIncident]);

  const positionBufferRef = useRef<PositionUpdate[]>([]);
  const positionFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyPositionUpdates = useCallback((updates: PositionUpdate[]) => {
    if (!updates.length) return;
    setRawMapData((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      for (const u of updates) {
        if (u.entityType === 'client') {
          next.clients = prev.clients.map((c) =>
            c.id === u.id ? { ...c, lat: u.lat, lng: u.lng } : c,
          );
        } else if (u.entityType === 'officer') {
          next.officers = prev.officers.map((o) =>
            o.id === u.id ? { ...o, lat: u.lat, lng: u.lng } : o,
          );
        } else if (u.entityType === 'vehicle') {
          next.vehicles = prev.vehicles.map((v) =>
            v.id === u.id ? { ...v, lat: u.lat, lng: u.lng } : v,
          );
        } else if (u.entityType === 'fleet') {
          next.fleet = (prev.fleet ?? []).map((v) =>
            v.id === u.id ? { ...v, lat: u.lat, lng: u.lng } : v,
          );
        }
      }
      return next;
    });
  }, []);

  const queuePositionUpdates = useCallback(
    (updates: PositionUpdate[]) => {
      positionBufferRef.current.push(...updates);
      if (positionFlushRef.current) return;
      positionFlushRef.current = setTimeout(() => {
        const batch = positionBufferRef.current;
        positionBufferRef.current = [];
        positionFlushRef.current = null;
        applyPositionUpdates(batch);
      }, 600);
    },
    [applyPositionUpdates],
  );

  const handleIncidentCreated = useCallback(
    (raw: Parameters<typeof normalizeSocketIncident>[0]) => {
      const incident = normalizeSocketIncident(raw);
      setRawMapData((prev) => {
        if (!prev) return prev;
        if (prev.incidents.some((i) => i.id === incident.id)) return prev;
        return { ...prev, incidents: [incident, ...prev.incidents] };
      });
      if (incident.category === 'PANIC' || incident.priority === 'CRITICAL') {
        selectIncident(incident);
      }
      if (incident.category === 'THEFT_RECOVERY') {
        setTheftRecoveryMode(true);
      }
    },
    [selectIncident],
  );

  useEffect(() => {
    if (isDemoMode()) {
      setLiveConnected(true);
      return;
    }

    const session = getSession('admin');
    if (!session) return;
    const base = getSocketUrl();
    if (!base) return;

    const socket: Socket = io(`${base}/realtime`, {
      auth: { token: session.accessToken },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on('incident:created', (incident: MapIncident) => handleIncidentCreated(incident));
    socket.on('incident.created', (incident: MapIncident) => handleIncidentCreated(incident));
    socket.on('position:update', (updates: PositionUpdate[]) => queuePositionUpdates(updates));

    const poll = shouldBackgroundPoll()
      ? setInterval(() => void reload({ silent: true }), 60000)
      : null;

    return () => {
      socket.disconnect();
      if (poll) clearInterval(poll);
      if (positionFlushRef.current) clearTimeout(positionFlushRef.current);
    };
  }, [handleIncidentCreated, queuePositionUpdates, reload]);

  useEffect(() => {
    if (!replayActive) {
      if (replayRef.current) clearInterval(replayRef.current);
      setReplayProgress(1);
      return;
    }
    setReplayProgress(0);
    replayRef.current = setInterval(() => {
      setReplayProgress((p) => {
        if (p >= 1) {
          setReplayActive(false);
          return 1;
        }
        return Math.min(1, p + 0.04);
      });
    }, 200);
    return () => {
      if (replayRef.current) clearInterval(replayRef.current);
    };
  }, [replayActive]);

  useEffect(() => {
    if (!theftRecoveryMode || !mapData) return;
    const stolen = mapData.vehicles.find((v) => v.vehicleType === 'STOLEN');
    if (stolen) {
      setTheftFocusId(stolen.id);
      setFlyTo({ lat: stolen.lat, lng: stolen.lng, zoom: 16 });
    }
  }, [theftRecoveryMode, mapData?.vehicles]);

  useEffect(() => {
    return subscribeVehicleFocus((detail) => {
      setTheftRecoveryMode(true);
      setTheftFocusId(detail.vehicleId);
      const vehicle = rawMapData?.vehicles.find((v) => v.id === detail.vehicleId);
      if (vehicle) setFlyTo({ lat: vehicle.lat, lng: vehicle.lng, zoom: 16 });
      void reload({ silent: true });
    });
  }, [rawMapData?.vehicles, reload]);

  async function sendVehicleRemote(vehicleId: string, action: VehicleRemoteAction): Promise<boolean> {
    try {
      await adminApi.post(`/control-room/client-vehicles/${vehicleId}/remote`, { action });
      void reload({ silent: true });
      return true;
    } catch {
      return false;
    }
  }

  function returnToOverview() {
    setSelectedIncidentId(null);
    setFollowIncidentId(null);
    setSelectedAsset(null);
    setTheftRecoveryMode(false);
    setTheftFocusId(null);
    setFlyTo(null);
    setOverviewTrigger((n) => n + 1);
  }


  function toggleFullscreen() {
    const el = mapWrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen();
      setFullscreen(true);
    } else {
      void document.exitFullscreen();
      setFullscreen(false);
    }
  }

  useEffect(() => {
    function onFsChange() {
      setFullscreen(!!document.fullscreenElement);
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const filteredIncidents = useMemo(() => {
    if (!mapData) return [];
    const q = search.trim().toLowerCase();
    if (!q) return mapData.incidents;
    return mapData.incidents.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.type.toLowerCase().includes(q) ||
        (i.address?.toLowerCase().includes(q) ?? false),
    );
  }, [mapData, search]);

  const searchMatches = useMemo(() => {
    if (!mapData || !search.trim()) return null;
    const q = search.trim().toLowerCase();
    return {
      clients: mapData.clients.filter((c) => c.name.toLowerCase().includes(q)),
      officers: mapData.officers.filter((o) => o.name.toLowerCase().includes(q)),
      vehicles: mapData.vehicles.filter(
        (v) =>
          v.registration.toLowerCase().includes(q) ||
          v.make.toLowerCase().includes(q),
      ),
      incidents: mapData.incidents.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.type.toLowerCase().includes(q),
      ),
    };
  }, [mapData, search]);

  if (loading && !mapData) return <LoadingSpinner label="Loading operations data..." fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  if (!mapData) return null;

  const actionItems = [
    {
      id: 'theft',
      label: 'Theft Recovery',
      active: theftRecoveryMode,
      tone: 'danger' as const,
      onClick: () => setTheftRecoveryMode((v) => !v),
    },
    {
      id: 'replay',
      label: 'Replay Trail',
      active: replayActive,
      onClick: () => setReplayActive((v) => !v),
    },
    {
      id: 'overview',
      label: 'Return to Overview',
      onClick: returnToOverview,
    },
    {
      id: 'fullscreen',
      label: fullscreen ? 'Exit Fullscreen' : 'Fullscreen',
      onClick: toggleFullscreen,
    },
    {
      id: 'refresh',
      label: 'Refresh map data',
      onClick: () => void reload({ silent: true }),
    },
  ];


  const selection = resolveLiveSelection(mapData, selectedIncidentId, selectedAsset);
  const chip = liveSelectionChip(selection);
  const point = liveSelectionPoint(selection);
  const selectedLabel =
    point && chip && selection?.kind !== 'incident' ? { ...point, label: chip.title } : null;
  function closePanel() {
    setSelectedIncidentId(null);
    setFollowIncidentId(null);
    setSelectedAsset(null);
    setPanelDocked(false);
  }
  const camSite = camSiteId ? mapData.properties.find((p) => p.id === camSiteId) ?? null : null;
  const dockCtx: CameraDockContext | null = camSite
    ? { key: `site:${camSite.id}`, kind: 'site', title: camSite.name, sub: `Site cameras · ${camSite.alarmStatus.replace(/_/g, ' ').toLowerCase()}`, tone: /TRIGGER|ALARM|PANIC/i.test(camSite.alarmStatus) ? 'critical' : 'ok', point: { lat: camSite.lat, lng: camSite.lng }, siteId: camSite.id }
    : selection?.kind === 'incident'
      ? {
          key: `incident:${selection.incident.id}`,
          kind: 'incident',
          title: selection.incident.name,
          sub: `${selection.incident.priority} priority · ${selection.incident.address ?? 'location on map'}`,
          tone: /CRIT|HIGH/i.test(selection.incident.priority) ? 'critical' : 'warn',
          point: { lat: selection.incident.lat, lng: selection.incident.lng },
          vehicleId: selection.incident.vehicleId ?? null,
        }
      : selection && point && chip
        ? {
            key: `${selection.kind}:${selectedAsset?.id ?? ''}`,
            kind: selection.kind,
            title: chip.title,
            sub: selection.kind === 'vehicle' || selection.kind === 'fleet' ? 'Coverage at current position' : 'Cameras near this location',
            tone: 'ok',
            point,
            vehicleId: selection.kind === 'vehicle' ? selection.vehicle.id : null,
            fleetId: selection.kind === 'fleet' ? selection.vehicle.id : null,
          }
        : null;
  const dockOpen = Boolean(dockCtx) && !dockHidden;
  const dockKey = dockCtx?.key ?? '';
  if (dockKey !== lastDockKey.current) {
    lastDockKey.current = dockKey;
    if (dockHidden && dockKey) queueMicrotask(() => setDockHidden(false));
  }
  const cameraSites = resources.sites
    .map((s) => {
      const p = mapData.properties.find((x) => x.id === s.id);
      const cams = (s.cameras ?? []).filter((c) => !c.isInterior);
      if (!p || !cams.length) return null;
      return {
        id: s.id,
        lat: p.lat,
        lng: p.lng,
        count: cams.length,
        online: cams.filter((c) => !/OFF|FAULT|LOST/i.test(c.status || '')).length,
        selected: dockOpen && dockCams[0]?.siteId === s.id,
        near: dockOpen && dockCams.some((c) => c.siteId === s.id),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const assetCount =
    mapData.clients.length + mapData.officers.length + mapData.vehicles.length + (mapData.fleet?.length ?? 0);

  return (
    <div
      ref={mapWrapRef}
      className={`cr-live command-centre command-centre--tracker ${fullscreen ? 'command-centre--fullscreen' : ''} ${
        assetsOpen ? 'cr-live--assets' : ''
      } ${selection ? 'cr-live--sheet' : ''} ${panelDocked && selection ? 'cr-live--panel-docked' : ''} ${dockOpen ? (dockMin ? 'cr-live--dock-min' : 'cr-live--dock') : ''}`}
    >
      <div className="cr-live__map command-map-wrap">
        <CommandCentreMap
          data={mapData}
          visibility={visibility}
          selectedIncidentId={selectedIncidentId}
          followIncidentId={followIncidentId}
          flyTo={flyTo}
          returnToOverview={overviewTrigger}
          replayProgress={replayProgress}
          theftRecoveryFocusId={theftFocusId}
          onSelectIncident={(id) => {
            const incident = mapData.incidents.find((i) => i.id === id);
            if (incident) {
              setPanelDocked(true);
              selectIncident(incident);
            }
          }}
          onSelectPin={(pinId) => {
            setPanelDocked(true);
            selectPin(pinId);
          }}
          selectedLabel={selectedLabel}
          onDispatchAssigned={() => void reload({ silent: true })}
          onVehicleRemote={async (vehicleId, action) => {
            await sendVehicleRemote(vehicleId, action);
          }}
          focusOffsetY={selection ? focusOffset : 0}
          onIncidentAction={(id, action) => {
            const incident = mapData.incidents.find((i) => i.id === id);
            if (!incident) return;
            if (action === 'cameras') {
              selectIncident(incident, { fly: false });
              setDockHidden(false);
              setDockMin(false);
            } else selectIncident(incident, { tab: action, fly: false });
          }}
          cameraSites={cameraSites}
          onSelectCameraSite={(id) => {
            const p = mapData.properties.find((x) => x.id === id);
            setSelectedIncidentId(null);
            setFollowIncidentId(null);
            setSelectedAsset(null);
            setCamSiteId(id);
            setDockHidden(false);
            setDockMin(false);
            if (p) setFlyTo({ lat: p.lat, lng: p.lng, zoom: 16 });
          }}
        />
      </div>

      <div className="portal-live__top cr-live__top" aria-label="Map controls">
        <button
          type="button"
          className="portal-live-layers cr-live-menu-btn"
          aria-label="Open menu"
          onClick={() => window.dispatchEvent(new Event(OPS_OPEN_NAV_EVENT))}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        </button>
        <button
          type="button"
          className={`portal-live-pill cr-live-pill ${assetsOpen ? 'is-open' : ''}`}
          onClick={() => setAssetsOpen((v) => !v)}
          aria-expanded={assetsOpen}
          aria-controls="cr-live-assets"
          title={assetsOpen ? 'Hide assets' : 'Show assets'}
        >
          <span className="portal-live-pill__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3Z" />
            </svg>
          </span>
          <span className="portal-live-pill__text">
            <strong>{chip?.title ?? 'Live operations'}</strong>
            <small>
              {chip?.sub ??
                `${liveConnected ? 'Online' : 'Connecting'} · ${assetCount} assets · ${filteredIncidents.length} incidents`}
            </small>
          </span>
        </button>

        <div className="cr-live__tools">
          <span className={`cr-live-badge ${liveConnected ? 'cr-live-badge--on' : ''}`}>
            <span aria-hidden />
            {liveConnected ? 'LIVE' : 'Connecting'}
          </span>
          <button
            type="button"
            className={`cr-live-tool ${incidentsOpen ? 'cr-live-tool--on' : ''}`}
            onClick={() => setIncidentsOpen((v) => !v)}
            aria-expanded={incidentsOpen}
          >
            Incidents · {filteredIncidents.length}
          </button>
          <DispatchLineButton phone={CONTROL_ROOM_LINE.phone} name={CONTROL_ROOM_LINE.name} />
          <OpsMenuDropdown
            label={
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
                <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
                <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
              </svg>
            }
            ariaLabel="Map actions"
            hideCaret
            align="right"
            className="cr-live-menu"
            triggerClassName="portal-live-layers cr-live-iconbtn"
            items={actionItems}
          />
          <MapLayersMenu
            visibility={visibility}
            onChange={setVisibility}
            triggerClassName="portal-live-layers cr-live-iconbtn"
          />
          <span className="cr-live-bell">
            <NotificationCenter />
          </span>
          <ThemeToggle className="theme-toggle--compact cr-live-theme" />
        </div>
      </div>

      {assetsOpen && !(panelDocked && selection) ? (
        <div className="cr-live__assets" id="cr-live-assets">
          <CommandAssetsPanel
            data={mapData}
            selected={selectedAsset}
            onSelect={(asset) => {
              setPanelDocked(false);
              selectAsset(asset);
              if (window.matchMedia('(max-width: 820px)').matches) setAssetsOpen(false);
            }}
            query={search}
            onQueryChange={setSearch}
            renderExpanded={(asset) => (
              <AssetInlineTools
                asset={asset}
                data={mapData}
                resources={resources}
                onSelectIncident={(incident) => selectIncident(incident)}
                onFocus={(lat, lng) => setFlyTo({ lat, lng, zoom: 16 })}
                onToggleReplay={() => setReplayActive((v) => !v)}
                replayActive={replayActive}
                onChanged={() => void reload({ silent: true })}
              />
            )}
          />
        </div>
      ) : null}

      {incidentsOpen && (
        <div className="command-incident-drawer cr-live__incidents">
          <div className="command-incident-drawer__header">
            <h2>Active incidents</h2>
            <div className="command-incident-drawer__actions">
              <Link href={CONTROL_ROOM_ROUTES.incidents} className="link-sm">View all</Link>
              <button type="button" className="btn-ghost" onClick={() => setIncidentsOpen(false)}>
                Close
              </button>
            </div>
          </div>
          {searchMatches && search.trim() && (
            <div className="command-search-results">
              {searchMatches.clients.length > 0 && (
                <p>{searchMatches.clients.length} client match(es)</p>
              )}
              {searchMatches.officers.length > 0 && (
                <p>{searchMatches.officers.length} officer match(es)</p>
              )}
              {searchMatches.vehicles.length > 0 && (
                <p>{searchMatches.vehicles.length} vehicle match(es)</p>
              )}
            </div>
          )}
          <ul className="command-incident-list">
            {filteredIncidents.length === 0 && (
              <li className="command-incident-empty">No active incidents</li>
            )}
            {filteredIncidents.map((incident) => (
              <li
                key={incident.id}
                className={`command-incident-item ${
                  selectedIncidentId === incident.id ? 'command-incident-item--selected' : ''
                }`}
              >
                <button
                  type="button"
                  className="command-incident-item__body"
                  onClick={() => selectIncident(incident)}
                >
                  <div className="command-incident-item__row">
                    <span className={`incident-type incident-type--${(incident.priority ?? 'medium').toLowerCase()}`}>
                      {(incident.category ?? incident.type ?? 'ALERT').replaceAll('_', ' ')}
                    </span>
                    <span className="command-incident-status">{(incident.status ?? '').replaceAll('_', ' ')}</span>
                  </div>
                  <strong className="command-incident-item__name">{incident.name}</strong>
                  <span className="command-incident-item__meta text-muted">
                    {incident.address ?? 'Unknown'}
                    {incident.nearestUnitKm != null && ` · ${incident.nearestUnitKm.toFixed(1)} km`}
                  </span>
                </button>
                <div className="command-incident-item__actions">
                  <DispatchMenuButton
                    incidentId={incident.id}
                    onAssigned={() => void reload({ silent: true })}
                  />
                  <IncidentDetailsMenu
                    incident={incident}
                    onFocusMap={() => selectIncident(incident)}
                  />
                  <CallActions
                    compact
                    target={{
                      name: incident.name,
                      phone: incident.clientPhone ?? undefined,
                      userId: incident.clientUserId,
                      incidentId: incident.id,
                      role: 'CLIENT',
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dockOpen && dockCtx ? (
        <CameraDock
          ctx={dockCtx}
          data={mapData}
          resources={resources}
          minimised={dockMin}
          onMinimise={setDockMin}
          onClose={() => {
            setDockHidden(true);
            setCamSiteId(null);
          }}
          onFocusCamera={(c) => {
            if (c.at && c.siteId) setFlyTo({ lat: c.at.lat, lng: c.at.lng, zoom: 16 });
          }}
          onSelectedChange={setDockCams}
        />
      ) : null}

      <ControlRoomLiveSheet
        selection={selection}
        replayActive={replayActive}
        onToggleReplay={() => setReplayActive((v) => !v)}
        onFocus={(lat, lng) => setFlyTo({ lat, lng, zoom: 16 })}
        onClose={closePanel}
        docked={panelDocked}
        onDispatchAssigned={() => void reload({ silent: true })}
        onVehicleRemote={sendVehicleRemote}
        data={mapData}
        raw={rawMapData}
        resources={resources}
        incidentTab={incidentTab}
        onIncidentTab={setIncidentTab}
      />
    </div>
  );
}

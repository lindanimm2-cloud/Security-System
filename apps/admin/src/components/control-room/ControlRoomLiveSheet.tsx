'use client';

import Link from 'next/link';
import { useBottomSheet } from '@/hooks/useBottomSheet';
import { useDragPosition } from '@/hooks/useDragPosition';
import { useEffect, useState, type ReactNode } from 'react';
import { CallActions } from '@/components/calls/CallActions';
import { IncidentCommandPanel, type IncidentTab } from '@/components/control-room/IncidentCommandPanel';
import type { OpsResources } from '@/hooks/useOpsResources';
import type { CommandAssetSelection } from '@/components/maps/CommandAssetsPanel';
import type {
  MapClient,
  MapCommandData,
  MapFleetVehicle,
  MapIncident,
  MapOfficer,
  MapTelemetry,
  MapVehicle,
} from '@/components/maps/map-types';
import { TelemetryGrid } from '@/components/maps/TelemetryGrid';
import { VehicleRemotePad } from '@/components/vehicle/VehicleRemotePad';
import { CONTROL_ROOM_ROUTES, customerHref } from '@/lib/control-room-routes';
import { motionStatusFromSpeed, type AssetMotionStatus } from '@/lib/demo-telemetry';
import type { VehicleRemoteAction } from '@/lib/vehicle-remote';

/**
 * Floating dark bottom card for the control-room live map — same visual language as the
 * client portal Live sheet (drag handle, title, status line, address, three actions,
 * Fuel & telemetry). Shows the selected incident or tracked asset.
 */

type Resolved =
  | { kind: 'incident'; incident: MapIncident }
  | { kind: 'vehicle'; vehicle: MapVehicle }
  | { kind: 'fleet'; vehicle: MapFleetVehicle }
  | { kind: 'officer'; officer: MapOfficer }
  | { kind: 'client'; client: MapClient };

export function resolveLiveSelection(
  data: MapCommandData,
  incidentId: string | null,
  asset: CommandAssetSelection | null,
): Resolved | null {
  if (incidentId) {
    const incident = data.incidents.find((i) => i.id === incidentId);
    if (incident) return { kind: 'incident', incident };
  }
  if (!asset) return null;
  if (asset.kind === 'vehicle') {
    const vehicle = data.vehicles.find((v) => v.id === asset.id);
    if (vehicle) return { kind: 'vehicle', vehicle };
  }
  if (asset.kind === 'fleet') {
    const vehicle = (data.fleet ?? []).find((v) => v.id === asset.id);
    if (vehicle) return { kind: 'fleet', vehicle };
  }
  if (asset.kind === 'officer') {
    const officer = data.officers.find((o) => o.id === asset.id);
    if (officer) return { kind: 'officer', officer };
  }
  if (asset.kind === 'client') {
    const client = data.clients.find((c) => c.id === asset.id);
    if (client) return { kind: 'client', client };
  }
  return null;
}

/** Live position of the selected asset (follows socket position updates). */
export function liveSelectionPoint(sel: Resolved | null): { lat: number; lng: number } | null {
  if (!sel) return null;
  switch (sel.kind) {
    case 'incident':
      return { lat: sel.incident.lat, lng: sel.incident.lng };
    case 'vehicle':
    case 'fleet':
      return { lat: sel.vehicle.lat, lng: sel.vehicle.lng };
    case 'officer':
      return { lat: sel.officer.lat, lng: sel.officer.lng };
    case 'client':
      return { lat: sel.client.lat, lng: sel.client.lng };
  }
}

/** Short label + status for the top-left chip. */
export function liveSelectionChip(sel: Resolved | null): { title: string; sub: string } | null {
  if (!sel) return null;
  switch (sel.kind) {
    case 'incident':
      return {
        title: sel.incident.name,
        sub: `${label(sel.incident.category || sel.incident.type)} · ${label(sel.incident.status)}`,
      };
    case 'vehicle':
      return {
        title: [sel.vehicle.make, sel.vehicle.model].filter(Boolean).join(' ') || sel.vehicle.registration,
        sub: `${
          sel.vehicle.theftRecovery || sel.vehicle.vehicleType === 'STOLEN' || sel.vehicle.emergencyStatus
            ? 'Alert'
            : onlineWord(sel.vehicle.trackerStatus)
        } · ${Math.round(sel.vehicle.speed)} km/h`,
      };
    case 'fleet':
      return {
        title: sel.vehicle.callSign || sel.vehicle.registration,
        sub: `${onlineWord(sel.vehicle.trackerStatus)} · ${Math.round(sel.vehicle.speed)} km/h`,
      };
    case 'officer':
      return { title: sel.officer.name, sub: `${label(sel.officer.status)} · ${sel.officer.unitNumber}` };
    case 'client':
      return { title: sel.client.name, sub: `${label(sel.client.status)} · ${sel.client.batteryPct}% battery` };
  }
}

export function ControlRoomLiveSheet({
  selection,
  replayActive,
  onToggleReplay,
  onFocus,
  onClose,
  onDispatchAssigned,
  onVehicleRemote,
  data,
  raw,
  resources,
  incidentTab,
  docked = false,
  onIncidentTab,
}: {
  selection: Resolved | null;
  data: MapCommandData;
  raw: MapCommandData | null;
  resources: OpsResources;
  incidentTab: IncidentTab;
  /** Docked in place of the My Assets column (map-click flow): full height, no dragging. */
  docked?: boolean;
  onIncidentTab: (t: IncidentTab) => void;
  replayActive: boolean;
  onToggleReplay: () => void;
  onFocus: (lat: number, lng: number) => void;
  onClose: () => void;
  onDispatchAssigned: () => void;
  onVehicleRemote: (vehicleId: string, action: VehicleRemoteAction) => Promise<boolean>;
}) {
  const [commandOpen, setCommandOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const selectionKey = selection ? `${selection.kind}:${keyOf(selection)}` : '';
  const move = useDragPosition<HTMLElement>('4ds-cr-incident-panel-pos');
  const sheet = useBottomSheet<HTMLElement>(
    `${selectionKey}:${commandOpen ? 'cmd' : ''}:${selection?.kind === 'incident' ? incidentTab : ''}`,
  );

  useEffect(() => {
    setCommandOpen(false);
    setCopied(false);
  }, [selectionKey]);

  if (!selection) return null;

  const view = describe(selection);
  const mapsUrl = `https://www.google.com/maps?q=${view.lat},${view.lng}`;

  function share() {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (nav?.share) {
      void nav.share({ title: view.title, url: mapsUrl }).catch(() => undefined);
      return;
    }
    void nav?.clipboard?.writeText(mapsUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  }

  const shareButton = (
    <button type="button" className="portal-live-action" onClick={share}>
      <ActionIcon>{SHARE_ICON}</ActionIcon>
      {copied ? 'Copied' : 'Share'}
    </button>
  );

  let actions: ReactNode = null;
  if (selection.kind === 'incident') {
    actions = null;
  } else if (selection.kind === 'vehicle') {
    actions = (
      <>
        <button
          type="button"
          className={`portal-live-action ${commandOpen ? 'cr-live-action--on' : ''}`}
          onClick={() => setCommandOpen((v) => !v)}
          aria-expanded={commandOpen}
        >
          <ActionIcon>{SEND_ICON}</ActionIcon>
          Command
        </button>
        <button
          type="button"
          className={`portal-live-action ${replayActive ? 'cr-live-action--on' : ''}`}
          onClick={onToggleReplay}
        >
          <ActionIcon>{CLOCK_ICON}</ActionIcon>
          {replayActive ? 'Replaying' : 'History'}
        </button>
        {shareButton}
      </>
    );
  } else if (selection.kind === 'fleet') {
    actions = (
      <>
        <Link href={`${CONTROL_ROOM_ROUTES.fleet}?vehicle=${selection.vehicle.id}`} className="portal-live-action">
          <ActionIcon>{SEND_ICON}</ActionIcon>
          Command
        </Link>
        <button
          type="button"
          className={`portal-live-action ${replayActive ? 'cr-live-action--on' : ''}`}
          onClick={onToggleReplay}
        >
          <ActionIcon>{CLOCK_ICON}</ActionIcon>
          {replayActive ? 'Replaying' : 'History'}
        </button>
        {shareButton}
      </>
    );
  } else if (selection.kind === 'officer') {
    const officer = selection.officer;
    actions = (
      <>
        <div className="portal-live-action cr-live-action--host cr-live-action--calls">
          <CallActions
            compact
            target={{
              name: officer.name,
              phone: officer.phone ?? undefined,
              userId: officer.userId ?? undefined,
              role: 'OFFICER',
            }}
          />
          <span>Call</span>
        </div>
        <Link href={`${CONTROL_ROOM_ROUTES.officers}?officer=${officer.id}`} className="portal-live-action">
          <ActionIcon>{CLOCK_ICON}</ActionIcon>
          Profile
        </Link>
        {shareButton}
      </>
    );
  } else {
    const client = selection.client;
    actions = (
      <>
        <div className="portal-live-action cr-live-action--host cr-live-action--calls">
          <CallActions
            compact
            target={{ name: client.name, phone: client.phone ?? undefined, userId: client.id, role: 'CLIENT' }}
          />
          <span>Call</span>
        </div>
        <Link href={customerHref(client.id)} className="portal-live-action">
          <ActionIcon>{CLOCK_ICON}</ActionIcon>
          Record
        </Link>
        {shareButton}
      </>
    );
  }

  return (
    <section
      className={`portal-live-sheet cr-live-sheet sheet-drag${move.moved && !docked ? ' is-moved' : ''}${docked ? ' cr-live-sheet--docked' : ''}`}
      ref={(el) => {
        sheet.ref.current = el;
        move.ref.current = el;
      }}
      style={docked ? undefined : move.style}
      data-snap={sheet.snap}
      aria-label={`${view.title} details`}
    >
      <div className="sheet-drag__zone" {...sheet.dragProps}>
      <button className="portal-live-sheet__grab sheet-drag__handle" {...sheet.handleProps} />
      <button type="button" className="cr-live-sheet__close" onClick={onClose} aria-label="Close details">
        ×
      </button>
      <div className={`portal-live-sheet__head${docked ? '' : ' cr-live-sheet__move'}`} {...(docked ? {} : move.handleProps)}>
        <div className="portal-live-sheet__title">
          <span className={`portal-live-sheet__car cr-live-sheet__kind cr-live-sheet__kind--${selection.kind}`} aria-hidden>
            {KIND_ICON[selection.kind]}
          </span>
          <div>
            <h2>{view.title}</h2>
            <p data-sheet-peek>
              <span className={`portal-live-dot portal-live-dot--${view.motion}`} aria-hidden />
              {view.status}
            </p>
            <p className="portal-live-sheet__address">
              <span className="portal-live-sheet__pin" aria-hidden />
              {view.address || `${view.lat.toFixed(5)}, ${view.lng.toFixed(5)}`}
            </p>
          </div>
        </div>
      </div>
      </div>

      {actions ? <div className="portal-live-sheet__actions">{actions}</div> : null}

      {selection.kind === 'incident' ? (
        <IncidentCommandPanel
          incident={selection.incident}
          data={data}
          raw={raw}
          resources={resources}
          tab={incidentTab}
          onTab={onIncidentTab}
          replayActive={replayActive}
          onToggleReplay={onToggleReplay}
          onFocus={onFocus}
          onDispatchAssigned={onDispatchAssigned}
          onSecurityChanged={onDispatchAssigned}
        />
      ) : null}

      {selection.kind === 'vehicle' && commandOpen ? (
        <div className="cr-live-sheet__command">
          <VehicleRemotePad
            variant="ops"
            layout="command"
            compact
            state={vehicleRemoteState(selection.vehicle)}
            vehicleLabel={view.title}
            registration={selection.vehicle.registration ?? null}
            emergencyStatus={vehicleRemoteState(selection.vehicle).emergencyStatus}
            onCommand={(action) => onVehicleRemote(selection.vehicle.id, action)}
          />
        </div>
      ) : null}

      {view.telemetry ? (
        <div className="portal-live-sheet__telemetry" data-sheet-full>
          <button type="button" className="sheet-drag__more" onClick={() => sheet.setSnap(sheet.snap === 'full' ? 'compact' : 'full')}>
            Fuel &amp; telemetry <span aria-hidden>{sheet.snap === 'full' ? '▾' : '▴'}</span>
          </button>
          <TelemetryGrid
            assetId={view.telemetry.id}
            speed={view.telemetry.speed}
            telemetry={view.telemetry.data}
            compact
          />
        </div>
      ) : null}
    </section>
  );
}

function keyOf(sel: Resolved): string {
  switch (sel.kind) {
    case 'incident':
      return sel.incident.id;
    case 'vehicle':
    case 'fleet':
      return sel.vehicle.id;
    case 'officer':
      return sel.officer.id;
    case 'client':
      return sel.client.id;
  }
}

type View = {
  title: string;
  status: string;
  motion: AssetMotionStatus;
  address: string | null;
  lat: number;
  lng: number;
  telemetry: { id: string; speed: number; data?: MapTelemetry | null } | null;
};

function describe(sel: Resolved): View {
  const now = (iso?: string | null) =>
    (iso ? new Date(iso) : new Date()).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
  switch (sel.kind) {
    case 'incident': {
      const i = sel.incident;
      // Header stays short — dispatch status, units and ETA live in the Response tab.
      const parts = [label(i.category || i.type), `${label(i.priority)} priority`];
      return {
        title: i.name,
        status: parts.filter(Boolean).join(' · '),
        motion: 'alert',
        address: i.address,
        lat: i.lat,
        lng: i.lng,
        telemetry: null,
      };
    }
    case 'vehicle': {
      const v = sel.vehicle;
      const alert = Boolean(v.theftRecovery || v.vehicleType === 'STOLEN' || v.emergencyStatus);
      const motion = motionStatusFromSpeed(v.speed, v.trackerStatus, alert);
      return {
        title: [v.make, v.model].filter(Boolean).join(' ') || v.registration,
        status: `${motion === 'alert' ? 'Alert' : onlineWord(v.trackerStatus)} · ${Math.round(v.speed)} km/h · ${now(v.updatedAt)} · ${v.registration}`,
        motion,
        address: v.address || v.owner,
        lat: v.lat,
        lng: v.lng,
        telemetry: { id: v.id, speed: v.speed, data: v.telemetry },
      };
    }
    case 'fleet': {
      const v = sel.vehicle;
      const motion = motionStatusFromSpeed(v.speed, v.trackerStatus, false);
      return {
        title: v.callSign || v.registration,
        status: `${onlineWord(v.trackerStatus)} · ${Math.round(v.speed)} km/h · ${now(v.updatedAt)} · ${v.crewCount} crew`,
        motion,
        address: v.address || [v.make, v.model].filter(Boolean).join(' '),
        lat: v.lat,
        lng: v.lng,
        telemetry: { id: v.id, speed: v.speed, data: v.telemetry },
      };
    }
    case 'officer': {
      const o = sel.officer;
      const s = (o.status || '').toUpperCase();
      const motion: AssetMotionStatus =
        s.includes('OFF') || s.includes('UNAVAILABLE') ? 'offline' : s.includes('EN_ROUTE') ? 'moving' : 'stopped';
      return {
        title: o.name,
        status: [label(o.status), o.unitNumber, o.eta ? `ETA ${o.eta}` : null].filter(Boolean).join(' · '),
        motion,
        address: o.zone || o.assignment || label(o.officerType),
        lat: o.lat,
        lng: o.lng,
        telemetry: null,
      };
    }
    case 'client': {
      const c = sel.client;
      const s = (c.status || '').toUpperCase();
      const motion: AssetMotionStatus =
        s.includes('ALERT') || s.includes('PANIC') ? 'alert' : s.includes('OFF') ? 'offline' : 'stopped';
      return {
        title: c.name,
        status: [label(c.status), `${c.batteryPct}% battery`, now(c.updatedAt)].join(' · '),
        motion,
        address: c.planName || label(c.clientType),
        lat: c.lat,
        lng: c.lng,
        telemetry: null,
      };
    }
  }
}

function vehicleRemoteState(v: MapVehicle) {
  const stolen = Boolean(v.theftRecovery || v.vehicleType === 'STOLEN');
  return {
    doorsLocked: v.doorsLocked ?? true,
    immobiliserOn: Boolean(v.immobiliserOn),
    theftRecovery: stolen,
    emergencyStatus: v.emergencyStatus ?? (stolen ? 'STOLEN' : null),
  };
}

function onlineWord(trackerStatus?: string | null) {
  const s = (trackerStatus || '').toUpperCase();
  return s.includes('OFF') || s.includes('NO_SIGNAL') || s.includes('LOST') ? 'Offline' : 'Online';
}

function label(value?: string | null) {
  if (!value) return '';
  const text = value.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function ActionIcon({ children }: { children: ReactNode }) {
  return (
    <span className="portal-live-action__icon" aria-hidden>
      {children}
    </span>
  );
}

const SEND_ICON = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <path d="M3.4 11.2 19.2 4.4a1 1 0 0 1 1.3 1.2l-2.6 14.2a1 1 0 0 1-1.7.5l-4.2-4.5-3.3 2.4a.8.8 0 0 1-1.3-.6V12l-3.7-1.1a1 1 0 0 1-.3-1.7Z" />
  </svg>
);

const CLOCK_ICON = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4.5l3 1.5" />
  </svg>
);

const SHARE_ICON = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" />
  </svg>
);

const CAR_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3ZM7.8 15.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8.4 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
  </svg>
);

const PERSON_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="8.5" r="3.2" />
    <path d="M5.8 19c1.1-3.2 3.3-4.8 6.2-4.8s5.1 1.6 6.2 4.8" strokeLinecap="round" />
  </svg>
);

const ALERT_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M12 3.8 21 19.6H3Z" strokeLinejoin="round" />
    <path d="M12 9.6v4.6" strokeLinecap="round" />
    <circle cx="12" cy="16.9" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

const KIND_ICON: Record<Resolved['kind'], ReactNode> = {
  incident: ALERT_ICON,
  vehicle: CAR_ICON,
  fleet: CAR_ICON,
  officer: PERSON_ICON,
  client: PERSON_ICON,
};

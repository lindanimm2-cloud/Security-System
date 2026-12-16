'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DockHint,
  OpsEmpty,
  OpsKv,
  OpsTabBody,
  OpsTabs,
  UnitList,
  VehicleSecurity,
  buildUnitRows,
  niceLabel,
} from '@/components/control-room/ops-tools';
import { TelemetryGrid } from './TelemetryGrid';
import type { OpsResources } from '@/hooks/useOpsResources';
import { CONTROL_ROOM_ROUTES, customerHref } from '@/lib/control-room-routes';
import { motionStatusFromSpeed } from '@/lib/demo-telemetry';
import { canAssignUnits, canImmobilise, canSendVehicleCommands } from '@/lib/ops-permissions';
import type { CommandAssetSelection } from './CommandAssetsPanel';
import type { MapCommandData, MapIncident } from './map-types';

export type AssetTab = 'overview' | 'cameras' | 'response' | 'security' | 'more';

const TABS: { id: AssetTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'response', label: 'Response' },
  { id: 'security', label: 'Security' },
  { id: 'more', label: 'More' },
];

/** Active incidents that belong to an asset (vehicle link, assigned officer, or reporting client). */
export function incidentsForAsset(data: MapCommandData, asset: CommandAssetSelection): MapIncident[] {
  const closed = (s: string) => ['RESOLVED', 'CLOSED', 'CANCELLED'].includes((s || '').toUpperCase());
  return data.incidents.filter((i) => {
    if (closed(i.status)) return false;
    if (asset.kind === 'vehicle') return i.vehicleId === asset.id;
    if (asset.kind === 'officer') {
      const o = data.officers.find((x) => x.id === asset.id);
      return Boolean(o && i.assignedOfficer && i.assignedOfficer === o.name);
    }
    return false;
  });
}

/**
 * Compact switchable toolbar rendered inside the selected My Assets list item.
 * Everything uses the asset's own data and the existing control-room APIs.
 */
export function AssetInlineTools({
  asset,
  data,
  resources,
  onSelectIncident,
  onFocus,
  onToggleReplay,
  replayActive,
  onChanged,
}: {
  asset: CommandAssetSelection;
  data: MapCommandData;
  resources: OpsResources;
  onSelectIncident: (incident: MapIncident) => void;
  onFocus: (lat: number, lng: number) => void;
  onToggleReplay: () => void;
  replayActive: boolean;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<AssetTab>('overview');
  useEffect(() => setTab('overview'), [asset.kind, asset.id]);

  const vehicle = asset.kind === 'vehicle' ? data.vehicles.find((v) => v.id === asset.id) ?? null : null;
  const fleet = asset.kind === 'fleet' ? (data.fleet ?? []).find((v) => v.id === asset.id) ?? null : null;
  const officer = asset.kind === 'officer' ? data.officers.find((o) => o.id === asset.id) ?? null : null;
  const client = asset.kind === 'client' ? data.clients.find((c) => c.id === asset.id) ?? null : null;
  const record = vehicle ? resources.clientVehicles.find((v) => v.id === vehicle.id) ?? null : null;
  const point = { lat: (vehicle ?? fleet ?? officer ?? client ?? asset).lat, lng: (vehicle ?? fleet ?? officer ?? client ?? asset).lng };
  const incidents = useMemo(() => incidentsForAsset(data, asset), [data, asset]);
  const target = incidents[0] ?? null;
  const units = useMemo(
    () => buildUnitRows(point, data, null).filter((u) => !(u.kind === asset.kind && u.id === asset.id) && !(asset.kind === 'fleet' && u.kind === 'vehicle' && u.id === asset.id)),
    [point.lat, point.lng, data, asset.kind, asset.id], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const trackerOnline = (s?: string | null) => !(s || '').toUpperCase().match(/OFF|NO_SIGNAL|LOST/);

  let overview: [string, ReactNode][] = [];
  if (vehicle) {
    const alert = Boolean(vehicle.theftRecovery || vehicle.vehicleType === 'STOLEN' || vehicle.emergencyStatus);
    overview = [
      ['Status', niceLabel(motionStatusFromSpeed(vehicle.speed, vehicle.trackerStatus, alert))],
      ['Speed', `${Math.round(vehicle.speed)} km/h`],
      ['Registration', vehicle.registration],
      ['Tracker', `${trackerOnline(vehicle.trackerStatus) ? 'Online' : 'Offline'}${record?.trackerLinked === false ? ' · not linked' : record?.trackerLinked ? ' · linked' : ''}`],
    ];
  } else if (fleet) {
    overview = [
      ['Status', niceLabel(fleet.status)],
      ['Speed', `${Math.round(fleet.speed)} km/h`],
      ['Registration', fleet.registration],
      ['Tracker', trackerOnline(fleet.trackerStatus) ? 'Online' : 'Offline'],
      ['Crew', `${fleet.crewCount}`],
    ];
  } else if (officer) {
    overview = [
      ['Status', niceLabel(officer.status)],
      ['Unit', officer.unitNumber],
      ['Zone', officer.zone ?? '—'],
      ['Vehicle', officer.vehicle ? `${officer.vehicle.callSign} · ${officer.vehicle.registration}` : '—'],
    ];
  } else if (client) {
    overview = [
      ['Status', niceLabel(client.status)],
      ['Plan', client.planName ?? niceLabel(client.clientType)],
      ['Battery', `${client.batteryPct}%`],
      ['Last fix', client.updatedAt ? new Date(client.updatedAt).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' }) : '—'],
    ];
  }

  const t = vehicle?.telemetry ?? fleet?.telemetry ?? null;

  return (
    <div className="asset-tools">
      <OpsTabs label={`${asset.label} actions`} value={tab} onChange={setTab} tabs={TABS} className="ops-switch--mini" />
      <OpsTabBody tab={tab} className="asset-tools__body">
        {tab === 'overview' ? (
          <>
            <OpsKv rows={overview} />
            <div className="asset-tools__inc">
              <small>Active incidents</small>
              {incidents.length ? (
                incidents.map((i) => (
                  <button key={i.id} type="button" className={`asset-tools__incbtn ops-pri--${i.priority.toLowerCase()}`} onClick={() => onSelectIncident(i)}>
                    <b>{i.name}</b>
                    <em>{i.priority}</em>
                    <span>{niceLabel(i.category || i.type)}</span>
                  </button>
                ))
              ) : (
                <span className="ops-muted">None</span>
              )}
            </div>
            {vehicle?.telemetry ? (
              <TelemetryGrid assetId={vehicle.id} speed={vehicle.speed} telemetry={vehicle.telemetry} compact />
            ) : fleet?.telemetry ? (
              <TelemetryGrid assetId={fleet.id} speed={fleet.speed} telemetry={fleet.telemetry} compact />
            ) : null}
          </>
        ) : null}

        {tab === 'cameras' ? (
          <DockHint />
        ) : null}

        {tab === 'response' ? (
          <>
            <p className="ops-caption">
              {target ? (
                <>
                  Assign to <b>{target.name}</b> · {target.priority}
                </>
              ) : (
                'Nearby units · no active incident on this asset'
              )}
            </p>
            <UnitList
              rows={units}
              incidentId={target?.id ?? null}
              incidentLabel={target?.name}
              canAssign={canAssignUnits()}
              onAssigned={onChanged}
              onFocus={(p) => onFocus(p.lat, p.lng)}
              limit={4}
            />
          </>
        ) : null}

        {tab === 'security' ? (
          vehicle ? (
            <VehicleSecurity
              vehicle={vehicle}
              record={record}
              canCommand={canSendVehicleCommands()}
              canImmobilise={canImmobilise()}
              onChanged={() => {
                resources.reload();
                onChanged();
              }}
              compact
            />
          ) : fleet ? (
            <>
              <OpsKv rows={[['Tracker', trackerOnline(fleet.trackerStatus) ? 'Online' : 'Offline'], ['Immobiliser', 'Not supported for fleet units']]} />
              <Link className="ops-btn ops-btn--xs" href={`${CONTROL_ROOM_ROUTES.fleet}?vehicle=${fleet.id}`}>
                Fleet controls
              </Link>
            </>
          ) : (
            <OpsEmpty>Vehicle security applies to tracked vehicles only.</OpsEmpty>
          )
        ) : null}

        {tab === 'more' ? (
          <>
            <div className="ops-row ops-row--wrap">
              {vehicle || fleet ? (
                <>
                  <button type="button" className={`ops-btn ops-btn--xs${replayActive ? ' is-on' : ''}`} onClick={onToggleReplay}>
                    {replayActive ? 'Stop trail' : 'Trail on map'}
                  </button>
                  <Link className="ops-btn ops-btn--xs" href="/control-room/replay">
                    Route replay
                  </Link>
                  <Link className="ops-btn ops-btn--xs" href={fleet ? `${CONTROL_ROOM_ROUTES.fleet}?vehicle=${fleet.id}` : CONTROL_ROOM_ROUTES.fleet}>
                    History
                  </Link>
                  <Link className="ops-btn ops-btn--xs" href="/control-room/fleet-analytics">
                    Reports
                  </Link>
                  <Link className="ops-btn ops-btn--xs" href="/control-room/dashcam">
                    Dash cam review
                  </Link>
                  <button type="button" className="ops-btn ops-btn--xs" onClick={() => setTab('security')}>
                    Commands
                  </button>
                </>
              ) : officer ? (
                <Link className="ops-btn ops-btn--xs" href={`${CONTROL_ROOM_ROUTES.officers}?officer=${officer.id}`}>
                  Officer profile
                </Link>
              ) : client ? (
                <Link className="ops-btn ops-btn--xs" href={customerHref(client.id)}>
                  Client record
                </Link>
              ) : null}
            </div>
            {t ? (
              <>
                <small className="asset-tools__sub">Diagnostics · device</small>
                <OpsKv
                  rows={[
                    ['Battery', t.voltage != null ? `${t.voltage.toFixed(1)} V` : '—'],
                    ['GPS sats', t.satellites != null ? String(t.satellites) : '—'],
                    ['Fuel', t.fuelPct != null ? `${Math.round(t.fuelPct)}%` : '—'],
                    ['Odometer', t.odoKm != null ? `${Math.round(t.odoKm).toLocaleString('en-ZA')} km` : '—'],
                  ]}
                />
              </>
            ) : null}
          </>
        ) : null}
      </OpsTabBody>
    </div>
  );
}

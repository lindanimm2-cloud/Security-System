'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  motionStatusFromSpeed,
  type AssetMotionStatus,
} from '@/lib/demo-telemetry';
import type {
  MapClient,
  MapCommandData,
  MapFleetVehicle,
  MapOfficer,
  MapVehicle,
} from './map-types';

export type CommandAssetKind = 'client' | 'officer' | 'vehicle' | 'fleet';

export type CommandAssetSelection = {
  kind: CommandAssetKind;
  id: string;
  lat: number;
  lng: number;
  label: string;
};

type AssetRow = CommandAssetSelection & {
  subtitle: string;
  status: AssetMotionStatus;
  meta: string;
};

const STATUS_LABEL: Record<AssetMotionStatus, string> = {
  moving: 'Moving',
  idling: 'Idling',
  stopped: 'Stopped',
  offline: 'Offline',
  alert: 'Alert',
};

function clientStatus(c: MapClient): AssetMotionStatus {
  const s = (c.status || '').toUpperCase();
  if (s.includes('ALERT') || s.includes('PANIC')) return 'alert';
  if (s.includes('OFF') || s.includes('INACTIVE')) return 'offline';
  return 'stopped';
}

function officerStatus(o: MapOfficer): AssetMotionStatus {
  const s = (o.status || '').toUpperCase();
  if (s.includes('EN_ROUTE') || s.includes('RESPOND')) return 'moving';
  if (s.includes('BUSY') || s.includes('ON_SCENE')) return 'idling';
  if (s.includes('OFF') || s.includes('UNAVAILABLE')) return 'offline';
  return 'stopped';
}

function vehicleRow(v: MapVehicle): AssetRow {
  const alert = Boolean(v.theftRecovery || v.vehicleType === 'STOLEN' || v.emergencyStatus);
  return {
    kind: 'vehicle',
    id: v.id,
    lat: v.lat,
    lng: v.lng,
    label: `${v.make} ${v.model}`.trim() || v.registration,
    subtitle: v.address || v.owner || v.registration,
    status: motionStatusFromSpeed(v.speed, v.trackerStatus, alert),
    meta: `${Math.round(v.speed)} km/h · ${v.registration}`,
  };
}

function fleetRow(v: MapFleetVehicle): AssetRow {
  return {
    kind: 'fleet',
    id: v.id,
    lat: v.lat,
    lng: v.lng,
    label: v.callSign || v.registration,
    subtitle: v.address || `${v.make} ${v.model}`.trim(),
    status: motionStatusFromSpeed(v.speed, v.trackerStatus, false),
    meta: `${Math.round(v.speed)} km/h · ${v.registration}`,
  };
}

function buildRows(data: MapCommandData): AssetRow[] {
  const clients: AssetRow[] = data.clients.map((c) => ({
    kind: 'client' as const,
    id: c.id,
    lat: c.lat,
    lng: c.lng,
    label: c.name,
    subtitle: c.planName || c.clientType.replaceAll('_', ' '),
    status: clientStatus(c),
    meta: `${c.batteryPct}% battery`,
  }));
  const officers: AssetRow[] = data.officers.map((o) => ({
    kind: 'officer' as const,
    id: o.id,
    lat: o.lat,
    lng: o.lng,
    label: o.name,
    subtitle: o.zone || o.assignment || o.officerType.replaceAll('_', ' '),
    status: officerStatus(o),
    meta: o.unitNumber,
  }));
  const vehicles = data.vehicles.map(vehicleRow);
  const fleet = (data.fleet ?? []).map(fleetRow);
  return [...vehicles, ...fleet, ...clients, ...officers];
}

export function CommandAssetsPanel({
  data,
  selected,
  onSelect,
  query,
  onQueryChange,
  renderExpanded,
}: {
  data: MapCommandData;
  selected: CommandAssetSelection | null;
  onSelect: (asset: CommandAssetSelection) => void;
  query: string;
  onQueryChange: (q: string) => void;
  /** Inline action toolbar shown inside the selected list item only. */
  renderExpanded?: (asset: CommandAssetSelection) => ReactNode;
}) {
  const [statusFilter, setStatusFilter] = useState<AssetMotionStatus | 'all'>('all');
  const rows = useMemo(() => buildRows(data), [data]);
  const listRef = useRef<HTMLUListElement>(null);
  const selectedKey = selected ? `${selected.kind}:${selected.id}` : null;

  // Shared context: when the selection is set from elsewhere (map incident), make sure it is
  // visible in the list — clear a status filter that hides it and scroll it into view.
  useEffect(() => {
    if (!selectedKey) return;
    const row = rows.find((r) => `${r.kind}:${r.id}` === selectedKey);
    if (row && statusFilter !== 'all' && row.status !== statusFilter) setStatusFilter('all');
    const t = window.setTimeout(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-asset-key="${CSS.escape(selectedKey)}"]`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(t);
  }, [selectedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const base: Record<AssetMotionStatus, number> = {
      moving: 0,
      idling: 0,
      stopped: 0,
      offline: 0,
      alert: 0,
    };
    for (const row of rows) base[row.status] += 1;
    return base;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.label.toLowerCase().includes(q) ||
        row.subtitle.toLowerCase().includes(q) ||
        row.meta.toLowerCase().includes(q)
      );
    });
  }, [rows, query, statusFilter]);

  const chips: Array<{ id: AssetMotionStatus | 'all'; label: string; count: number }> = [
    { id: 'all', label: 'All', count: rows.length },
    { id: 'moving', label: 'Moving', count: counts.moving },
    { id: 'idling', label: 'Idling', count: counts.idling },
    { id: 'stopped', label: 'Stopped', count: counts.stopped },
    { id: 'offline', label: 'Offline', count: counts.offline },
    { id: 'alert', label: 'Alert', count: counts.alert },
  ];

  return (
    <aside className="command-assets">
      <div className="command-assets__header">
        <div>
          <h2>My assets</h2>
          <p className="command-assets__sub">{rows.length} tracked · live ops</p>
        </div>
      </div>

      <div className="command-assets__counts" role="tablist" aria-label="Asset status filters">
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            role="tab"
            aria-selected={statusFilter === chip.id}
            className={`command-assets__chip command-assets__chip--${chip.id} ${
              statusFilter === chip.id ? 'command-assets__chip--on' : ''
            }`}
            onClick={() => setStatusFilter(chip.id)}
          >
            <strong>{chip.count}</strong>
            <span>{chip.label}</span>
          </button>
        ))}
      </div>

      <label className="command-assets__search">
        <span className="sr-only">Search assets</span>
        <input
          type="search"
          placeholder="Search devices…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
      </label>

      <ul className="command-assets__list" ref={listRef}>
        {filtered.length === 0 && (
          <li className="command-assets__empty">No assets match</li>
        )}
        {filtered.map((row) => {
          const active = selected?.kind === row.kind && selected.id === row.id;
          return (
            <li
              key={`${row.kind}:${row.id}`}
              data-asset-key={`${row.kind}:${row.id}`}
              className={active && renderExpanded ? 'command-assets__li--open' : undefined}
            >
              <button
                type="button"
                className={`command-assets__item ${active ? 'command-assets__item--active' : ''}`}
                onClick={() =>
                  onSelect({
                    kind: row.kind,
                    id: row.id,
                    lat: row.lat,
                    lng: row.lng,
                    label: row.label,
                  })
                }
              >
                <span className={`command-assets__dot command-assets__dot--${row.status}`} aria-hidden />
                <span className="command-assets__body">
                  <strong>{row.label}</strong>
                  <span>{row.subtitle}</span>
                  <span className="command-assets__meta">
                    {STATUS_LABEL[row.status]} · {row.meta}
                  </span>
                </span>
              </button>
              {active && renderExpanded ? (
                <div className="command-assets__tools">
                  {renderExpanded({ kind: row.kind, id: row.id, lat: row.lat, lng: row.lng, label: row.label })}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

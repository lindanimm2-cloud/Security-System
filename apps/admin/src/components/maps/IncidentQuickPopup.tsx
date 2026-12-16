'use client';

import { useState } from 'react';
import { buildUnitRows, fleetForOfficer, niceLabel, useDispatchOptions } from '@/components/control-room/ops-tools';
import { officerStatusLabel } from '@/lib/officer-status';
import { EST_FOOTNOTE, fmtKm } from '@/lib/ops-geo';
import type { MapCommandData, MapIncident } from './map-types';

export type IncidentQuickAction = 'response' | 'cameras' | 'security';

/**
 * Top map popup — "what is happening": a compact incident summary plus three shortcuts
 * into the bottom command panel. No contact buttons, no duplicated management blocks.
 */
export function IncidentQuickPopup({
  incident,
  data,
  onAction,
}: {
  incident: MapIncident;
  data?: MapCommandData | null;
  onAction?: (incidentId: string, action: IncidentQuickAction) => void;
}) {
  const { options, loading } = useDispatchOptions(incident.id);
  const [unitsOpen, setUnitsOpen] = useState(false);

  const assignedName = options?.assignedOfficer ?? null;
  const assigned = assignedName ? options?.officers.find((o) => o.name === assignedName) ?? null : null;
  const fleet = data ? fleetForOfficer(data, assigned?.id) : null;
  const units = data ? buildUnitRows({ lat: incident.lat, lng: incident.lng }, data, options).filter((u) => u.available) : [];
  const officersAvail = units.filter((u) => u.kind === 'officer').length;
  const vehiclesAvail = units.filter((u) => u.kind === 'vehicle').length;
  const vehicleCall = assigned?.unitCallSign ?? fleet?.callSign ?? null;
  const vehicleReg = assigned?.registration ?? fleet?.registration ?? null;
  const km = assigned?.distanceKm ?? incident.nearestUnitKm ?? null;
  const eta = assigned?.eta ?? incident.nearestUnitEta ?? null;

  const act = (a: IncidentQuickAction) => onAction?.(incident.id, a);

  return (
    <div className={`map-popup-panel map-popup-panel--incident iq${unitsOpen ? ' is-units' : ''}`}>
      <div className="iq__head">
        <span className="iq__cat">{niceLabel(incident.category || incident.type).toUpperCase()}</span>
        <span className={`map-popup-priority map-popup-priority--${incident.priority.toLowerCase()}`}>{incident.priority}</span>
      </div>
      <strong className="iq__ref">{incident.name}</strong>
      <span className="iq__loc">{incident.address ?? 'Unknown location'}</span>

      <dl className="iq__grid">
        <div>
          <dt>Response officer</dt>
          <dd>{assignedName ?? incident.assignedOfficer ?? (loading ? '…' : 'Pending dispatch')}</dd>
        </div>
        <div>
          <dt>Response vehicle</dt>
          <dd>{vehicleCall ? `${vehicleCall}${vehicleReg ? ` · ${vehicleReg}` : ''}` : '—'}</dd>
        </div>
        <div>
          <dt>Distance · ETA</dt>
          <dd>{km != null ? `${fmtKm(km)} · ${eta ?? '—'}` : '—'}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd className="iq__status">
            {niceLabel(incident.status)}
            {assigned ? ` · ${officerStatusLabel(assigned.status)}` : ''}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        className={`iq__avail${unitsOpen ? ' is-open' : ''}`}
        aria-expanded={unitsOpen}
        onClick={() => setUnitsOpen((v) => !v)}
        disabled={!data}
      >
        <span className="iq__avail-dot" aria-hidden />
        <b>{loading && !options ? '…' : units.length}</b> available units
        <small>
          {officersAvail} officers · {vehiclesAvail} vehicles
        </small>
        <span aria-hidden className="iq__chev">{unitsOpen ? '▴' : '▾'}</span>
      </button>
      {unitsOpen ? (
        <div className="iq__units">
          {units.length ? (
            <ul>
              {units.slice(0, 6).map((u) => (
                <li key={u.key}>
                  <span className={`ops-unit__kind ops-unit__kind--${u.kind}`} aria-hidden>
                    {u.kind === 'officer' ? 'O' : 'V'}
                  </span>
                  <span className="iq__unit-name">
                    {u.name}
                    <small>{u.kind === 'officer' ? 'Officer' : 'Vehicle'}</small>
                  </span>
                  <span className="iq__unit-dist">
                    {fmtKm(u.km)}
                    <small>{u.eta}</small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ops-none">No available units right now.</p>
          )}
          <div className="iq__units-foot">
            {units.some((u) => u.est) ? <small>{EST_FOOTNOTE}</small> : <span />}
            <button type="button" className="ops-link" onClick={() => act('response')}>
              Assign in panel →
            </button>
          </div>
        </div>
      ) : null}

      <div className="iq__shortcuts" role="group" aria-label="Incident shortcuts">
        <button type="button" onClick={() => act('response')} data-iq="assign">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
            <circle cx="9" cy="8" r="3.2" />
            <path d="M3.5 19c.9-3 3-4.6 5.5-4.6s4.6 1.6 5.5 4.6M17 8v6M14 11h6" strokeLinecap="round" />
          </svg>
          Assign
        </button>
        <button type="button" onClick={() => act('cameras')} data-iq="cameras">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
            <rect x="3" y="7" width="12" height="10" rx="2" />
            <path d="m15 11 5-3v8l-5-3" strokeLinejoin="round" />
          </svg>
          Cameras
        </button>
        <button
          type="button"
          onClick={() => act('security')}
          data-iq="security"
          title={incident.vehicleId ? 'Vehicle security' : 'No vehicle linked to this incident'}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
            <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-2.5Z" strokeLinejoin="round" />
            <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Vehicle
        </button>
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { MapCommandData, MapIncident } from '@/components/maps/map-types';
import type { OpsResources } from '@/hooks/useOpsResources';
import { adminApi, type ApiResponse } from '@/lib/api-client';
import { CONTROL_ROOM_LINE } from '@/lib/control-room-line';
import { CONTROL_ROOM_ROUTES, documentsHref, incidentHref } from '@/lib/control-room-routes';
import { friendlyErrorMessage } from '@/lib/friendly-error';
import { officerStatusLabel } from '@/lib/officer-status';
import { fmtEstEta, fmtKm, haversineKm, type LatLng } from '@/lib/ops-geo';
import { TelemetryGrid } from '@/components/maps/TelemetryGrid';
import { canAssignUnits, canImmobilise, canSendVehicleCommands } from '@/lib/ops-permissions';
import {
  ContactsSection,
  DockHint,
  OpsEmpty,
  OpsKv,
  OpsSection,
  OpsTabBody,
  OpsTabs,
  UnitList,
  VehicleSecurity,
  assignOfficer,
  buildUnitRows,
  fleetForOfficer,
  niceLabel,
  useDispatchOptions,
  type OpsContact,
} from './ops-tools';

export type IncidentTab = 'response' | 'cameras' | 'security' | 'more';

export const INCIDENT_TABS: { id: IncidentTab; label: string }[] = [
  { id: 'response', label: 'Response' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'security', label: 'Security' },
  { id: 'more', label: 'More' },
];

const STEPS = ['OPEN', 'DISPATCHED', 'EN_ROUTE', 'ON_SCENE', 'RESOLVED'] as const;
const STEP_LABEL: Record<(typeof STEPS)[number], string> = {
  OPEN: 'Open',
  DISPATCHED: 'Dispatched',
  EN_ROUTE: 'En route',
  ON_SCENE: 'On scene',
  RESOLVED: 'Resolved',
};

function stepIndex(incidentStatus: string, officerStatus?: string | null) {
  const s = (incidentStatus || '').toUpperCase();
  const o = (officerStatus || '').toUpperCase();
  if (['RESOLVED', 'CLOSED', 'CANCELLED'].includes(s)) return 4;
  if (s === 'ON_SCENE' || o === 'ON_SCENE') return 3;
  if (s === 'EN_ROUTE' || o === 'EN_ROUTE') return 2;
  if (['DISPATCHED', 'ASSIGNED', 'IN_PROGRESS'].includes(s)) return 1;
  return 0;
}

type IncidentFile = {
  id: string;
  description?: string | null;
  user?: string | null;
  notes?: { id?: string; body?: string; text?: string; createdAt?: string; author?: string }[];
  dispatches?: { id: string; status: string; officer?: string | { name?: string } | null; createdAt?: string }[];
  media?: { id: string; name?: string; type?: string }[];
};

export function IncidentCommandPanel({
  incident,
  data,
  raw,
  resources,
  tab,
  onTab,
  replayActive,
  onToggleReplay,
  onFocus,
  onDispatchAssigned,
  onSecurityChanged,
}: {
  incident: MapIncident;
  /** Display data (masked for screenshots). */
  data: MapCommandData;
  /** Unmasked data — only used to dial the correct numbers. */
  raw: MapCommandData | null;
  resources: OpsResources;
  tab: IncidentTab;
  onTab: (t: IncidentTab) => void;
  replayActive: boolean;
  onToggleReplay: () => void;
  onFocus: (lat: number, lng: number) => void;
  onDispatchAssigned: () => void;
  onSecurityChanged: () => void;
}) {
  const { options, loading, error, reload } = useDispatchOptions(incident.id);
  const allowAssign = canAssignUnits();
  const point: LatLng = { lat: incident.lat, lng: incident.lng };
  const units = useMemo(() => buildUnitRows(point, data, options), [incident.lat, incident.lng, data, options]); // eslint-disable-line react-hooks/exhaustive-deps
  const assignedName = options?.assignedOfficer ?? null;
  const assigned = assignedName ? options?.officers.find((o) => o.name === assignedName) ?? null : null;
  const assignedFleet = fleetForOfficer(data, assigned?.id);
  const assignedMapOfficer = assigned ? data.officers.find((o) => o.id === assigned.id) ?? null : null;
  const trackPoint: LatLng | null = assignedFleet
    ? { lat: assignedFleet.lat, lng: assignedFleet.lng }
    : assignedMapOfficer
      ? { lat: assignedMapOfficer.lat, lng: assignedMapOfficer.lng }
      : null;
  const step = stepIndex(incident.status, assigned?.status);
  const vehicle = incident.vehicleId ? data.vehicles.find((v) => v.id === incident.vehicleId) ?? null : null;
  const record = vehicle ? resources.clientVehicles.find((v) => v.id === vehicle.id) ?? null : null;

  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => setMsg(null), [incident.id]);

  const refresh = () => {
    reload();
    onDispatchAssigned();
  };

  async function autoAssign() {
    setBusy('auto');
    setMsg(null);
    try {
      const name = await assignOfficer(incident.id, null);
      setMsg({ ok: true, text: `${name ?? 'Nearest officer'} auto-assigned.` });
      refresh();
    } catch (e) {
      setMsg({ ok: false, text: friendlyErrorMessage(e, 'action') });
    } finally {
      setBusy(null);
    }
  }

  async function alertAll() {
    setBusy('notify');
    setMsg(null);
    try {
      const r = await adminApi.post<ApiResponse<{ message?: string }>>('/control-room/dispatch/emergency-notify', { incidentId: incident.id });
      setMsg({ ok: true, text: r?.data?.message ?? 'Emergency alert sent.' });
    } catch (e) {
      setMsg({ ok: false, text: friendlyErrorMessage(e, 'action') });
    } finally {
      setBusy(null);
    }
  }

  const availableCount = units.filter((u) => u.available).length;

  return (
    <div className="ops-cmdpanel">
      <OpsTabs
        label="Incident command"
        value={tab}
        onChange={onTab}
        tabs={INCIDENT_TABS.map((t) =>
          t.id === 'response' && availableCount
            ? { ...t, badge: availableCount }
            : t.id === 'security' && !incident.vehicleId
              ? { ...t, label: 'Security' }
              : t,
        )}
      />
      <OpsTabBody tab={tab} className="ops-cmdpanel__body">
        {tab === 'response' ? (
          <>
            <ol className="ops-steps" aria-label="Response progress">
              {STEPS.map((s, i) => (
                <li key={s} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}>
                  <span aria-hidden />
                  {STEP_LABEL[s]}
                </li>
              ))}
            </ol>

            <OpsSection
              title="Assigned response"
              aside={
                trackPoint ? (
                  <button type="button" className="ops-link" onClick={() => onFocus(trackPoint.lat, trackPoint.lng)}>
                    Live tracking ◎
                  </button>
                ) : null
              }
            >
              {loading && !options ? (
                <OpsEmpty>Loading dispatch…</OpsEmpty>
              ) : error ? (
                <OpsEmpty>Dispatch service unavailable ({error}).</OpsEmpty>
              ) : assignedName ? (
                <div className="ops-assigned">
                  <div>
                    <small>Response officer</small>
                    <strong>{assignedName}</strong>
                    <span>{assigned ? officerStatusLabel(assigned.status) : 'Status not reported'}</span>
                  </div>
                  <div>
                    <small>Response vehicle</small>
                    <strong>{assigned?.unitCallSign ?? assignedFleet?.callSign ?? '—'}</strong>
                    <span>{assigned?.registration ?? assignedFleet?.registration ?? 'No vehicle logged'}</span>
                  </div>
                  <div>
                    <small>Distance · ETA</small>
                    <strong>{assigned ? fmtKm(assigned.distanceKm) : '—'}</strong>
                    <span>{assigned?.eta ? `ETA ${assigned.eta}` : '—'}</span>
                  </div>
                  {!trackPoint ? <p className="ops-foot">Live position not reported by this unit.</p> : null}
                </div>
              ) : (
                <OpsEmpty>No unit assigned yet.</OpsEmpty>
              )}
              <div className="ops-row">
                <button
                  type="button"
                  className="ops-btn ops-btn--primary"
                  disabled={!allowAssign || !options?.canDispatch || busy != null}
                  title={!allowAssign ? 'Your role cannot assign units' : !options?.canDispatch ? 'Incident cannot be dispatched' : 'Assign the nearest available officer'}
                  onClick={() => void autoAssign()}
                >
                  {busy === 'auto' ? 'Assigning…' : assignedName ? 'Assign another (nearest)' : 'Dispatch nearest'}
                </button>
                <button
                  type="button"
                  className="ops-btn"
                  disabled={!allowAssign || busy != null}
                  title="Alert all on-duty officers and supervisors"
                  onClick={() => void alertAll()}
                >
                  {busy === 'notify' ? 'Sending…' : 'Alert all units'}
                </button>
                <button type="button" className="ops-link" onClick={() => onTab('more')}>
                  Contacts
                </button>
              </div>
              {msg ? <p className={`ops-msg${msg.ok ? ' is-ok' : ' is-err'}`} role="status">{msg.text}</p> : null}
            </OpsSection>

            <OpsSection title="Nearest officers" aside={<small className="ops-muted">by distance</small>}>
              <UnitList
                rows={units.filter((u) => u.kind === 'officer' && u.name !== assignedName)}
                incidentId={incident.id}
                incidentLabel={incident.name}
                canAssign={allowAssign}
                canDispatch={options?.canDispatch ?? false}
                onAssigned={refresh}
                limit={4}
              />
            </OpsSection>
            <OpsSection title="Nearest vehicles" aside={<small className="ops-muted">from fleet GPS</small>}>
              <UnitList
                rows={units.filter((u) => u.kind === 'vehicle')}
                incidentId={incident.id}
                incidentLabel={incident.name}
                canAssign={allowAssign}
                canDispatch={options?.canDispatch ?? false}
                onAssigned={refresh}
                onFocus={(p) => onFocus(p.lat, p.lng)}
                limit={4}
              />
            </OpsSection>
          </>
        ) : null}

        {tab === 'cameras' ? (
          <DockHint />
        ) : null}

        {tab === 'security' ? (
          vehicle ? (
            <>
            <OpsSection title="Vehicle overview">
              <OpsKv
                rows={[
                  ['Status', `${Math.round(vehicle.speed || 0) > 5 ? 'Moving' : 'Stopped'} · ${Math.round(vehicle.speed || 0)} km/h`],
                  ['Registration', vehicle.registration],
                  ['Owner', vehicle.owner || '—'],
                  ['Active incident', `${incident.name} · ${incident.priority}`],
                ]}
              />
              {vehicle.telemetry ? <TelemetryGrid assetId={vehicle.id} speed={vehicle.speed} telemetry={vehicle.telemetry} compact /> : null}
            </OpsSection>
            <VehicleSecurity
              vehicle={vehicle}
              record={record}
              canCommand={canSendVehicleCommands()}
              canImmobilise={canImmobilise()}
              onChanged={() => {
                resources.reload();
                onSecurityChanged();
              }}
            />
            </>
          ) : (
            <OpsEmpty>No vehicle is linked to this incident. Vehicle security applies to tracked client vehicles only.</OpsEmpty>
          )
        ) : null}

        {tab === 'more' ? (
          <IncidentMore
            incident={incident}
            data={data}
            raw={raw}
            assignedName={assignedName}
            assignedOfficerId={assigned?.id ?? null}
            replayActive={replayActive}
            onToggleReplay={onToggleReplay}
          />
        ) : null}
      </OpsTabBody>
    </div>
  );
}

function IncidentMore({
  incident,
  data,
  raw,
  assignedName,
  assignedOfficerId,
  replayActive,
  onToggleReplay,
}: {
  incident: MapIncident;
  data: MapCommandData;
  raw: MapCommandData | null;
  assignedName: string | null;
  assignedOfficerId: string | null;
  replayActive: boolean;
  onToggleReplay: () => void;
}) {
  const [file, setFile] = useState<IncidentFile | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [noteMsg, setNoteMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [localNotes, setLocalNotes] = useState<{ body: string; at: string }[]>([]);

  useEffect(() => {
    let alive = true;
    setFile(null);
    setLocalNotes([]);
    adminApi
      .get<ApiResponse<IncidentFile>>(`/control-room/incidents/${incident.id}`)
      .then((r) => alive && setFile(r?.data ?? null))
      .catch((e) => alive && setFileErr(friendlyErrorMessage(e, 'load')));
    return () => {
      alive = false;
    };
  }, [incident.id]);

  async function addNote() {
    const body = note.trim();
    if (!body) return;
    setSaving(true);
    setNoteMsg(null);
    try {
      await adminApi.post(`/control-room/incidents/${incident.id}/notes`, { body });
      setLocalNotes((n) => [{ body, at: new Date().toISOString() }, ...n]);
      setNote('');
      setNoteMsg({ ok: true, text: 'Note saved to the incident file.' });
    } catch (e) {
      setNoteMsg({ ok: false, text: friendlyErrorMessage(e, 'save') });
    } finally {
      setSaving(false);
    }
  }

  const rawIncident = raw?.incidents.find((i) => i.id === incident.id) ?? null;
  const rawOfficer = assignedOfficerId ? raw?.officers.find((o) => o.id === assignedOfficerId) ?? null : null;
  const dispOfficer = assignedOfficerId ? data.officers.find((o) => o.id === assignedOfficerId) ?? null : null;
  const contacts: OpsContact[] = [
    {
      role: 'Assigned officer',
      name: assignedName ?? 'Not assigned',
      display: dispOfficer?.phone ?? null,
      target: rawOfficer?.phone || rawOfficer?.userId
        ? { name: rawOfficer.name, phone: rawOfficer.phone ?? undefined, userId: rawOfficer.userId ?? undefined, role: 'OFFICER', incidentId: incident.id }
        : null,
    },
    {
      role: 'Control room',
      name: CONTROL_ROOM_LINE.name,
      display: CONTROL_ROOM_LINE.display,
      target: { name: CONTROL_ROOM_LINE.name, phone: CONTROL_ROOM_LINE.phone, role: 'CONTROL_ROOM', incidentId: incident.id },
    },
    {
      role: 'Incident contact · reporting client',
      // Display the (screenshot-safe) incident alias; the call itself uses the real record below.
      name: incident.name,
      display: incident.clientPhone ?? null,
      target:
        rawIncident?.clientPhone || rawIncident?.clientUserId
          ? {
              name: file?.user ?? rawIncident.name,
              phone: rawIncident.clientPhone ?? undefined,
              userId: rawIncident.clientUserId,
              role: 'CLIENT',
              incidentId: incident.id,
            }
          : null,
    },
  ];

  const timeline: { at: string | null; text: string }[] = [
    { at: incident.createdAt, text: `${niceLabel(incident.category || incident.type)} raised · ${niceLabel(incident.priority)}` },
    ...(file?.dispatches ?? []).map((d) => ({
      at: d.createdAt ?? null,
      text: `Dispatch · ${typeof d.officer === 'string' ? d.officer : d.officer?.name ?? 'Officer'} · ${niceLabel(d.status)}`,
    })),
    ...[...(file?.notes ?? []).map((n) => ({ at: n.createdAt ?? null, body: n.body ?? n.text ?? '' })), ...localNotes.map((n) => ({ at: n.at, body: n.body }))].map(
      (n) => ({ at: n.at, text: `Note · ${n.body}` }),
    ),
  ];
  const time = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' }) : '—';
  const mediaCount = file?.media?.length ?? 0;

  return (
    <>
      <div className="ops-row ops-row--wrap">
        <Link className="ops-btn ops-btn--primary" href={incidentHref(incident.id)}>
          Full incident file
        </Link>
        <Link className="ops-btn" href={documentsHref({ incidentId: incident.id })}>
          Evidence{file ? ` · ${mediaCount}` : ''}
        </Link>
        {incident.trail.length > 1 ? (
          <button type="button" className={`ops-btn${replayActive ? ' is-on' : ''}`} onClick={onToggleReplay}>
            {replayActive ? 'Stop replay' : 'Route replay'}
          </button>
        ) : (
          <Link className="ops-btn" href="/control-room/replay" title="No live trail on this incident — open trip replay">
            Trip replay
          </Link>
        )}
        <Link className="ops-btn" href={CONTROL_ROOM_ROUTES.alertHistory}>
          Audit history
        </Link>
      </div>

      <OpsSection title="Contacts">
        <ContactsSection contacts={contacts} />
      </OpsSection>

      <OpsSection title="Notes">
        <div className="ops-notebox">
          <textarea
            rows={2}
            value={note}
            placeholder="Add an operator note…"
            onChange={(e) => setNote(e.target.value)}
            aria-label="Incident note"
          />
          <button type="button" className="ops-btn ops-btn--xs" disabled={!note.trim() || saving} onClick={() => void addNote()}>
            {saving ? 'Saving…' : 'Save note'}
          </button>
        </div>
        {noteMsg ? <p className={`ops-msg${noteMsg.ok ? ' is-ok' : ' is-err'}`} role="status">{noteMsg.text}</p> : null}
      </OpsSection>

      <OpsSection title="Timeline">
        {fileErr ? <OpsEmpty>Incident file unavailable ({fileErr}).</OpsEmpty> : null}
        <ol className="ops-timeline">
          {timeline.map((t, i) => (
            <li key={i}>
              <time>{time(t.at)}</time>
              <span>{t.text}</span>
            </li>
          ))}
        </ol>
      </OpsSection>
    </>
  );
}

/** Quick distance/ETA for the assigned unit when only map coordinates are known. */
export function estFrom(a: LatLng | null, b: LatLng) {
  if (!a) return null;
  const km = haversineKm(a, b);
  return { km, text: `${fmtKm(km)} · ${fmtEstEta(km)}` };
}

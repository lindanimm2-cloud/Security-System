'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CallActions } from '@/components/calls/CallActions';
import type { MapCommandData, MapFleetVehicle, MapVehicle } from '@/components/maps/map-types';
import type { OpsCamera, OpsClientVehicle, OpsResources } from '@/hooks/useOpsResources';
import { adminApi, type ApiResponse } from '@/lib/api-client';
import { openCctvMiniPlayer, subscribeCctvMiniPlayer, getCctvMiniPlayer } from '@/lib/cctv-mini-player';
import { CONTROL_ROOM_ROUTES } from '@/lib/control-room-routes';
import { type DispatchOptionsData, officerUnitLabel } from '@/lib/dispatch-types';
import { friendlyErrorMessage } from '@/lib/friendly-error';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import { DEMO_CLIP_POSTER, DEMO_CLIP_URL } from '@/lib/nexus-demo/fleet';
import { officerStatusLabel } from '@/lib/officer-status';
import { EST_FOOTNOTE, fmtEstEta, fmtKm, haversineKm, type LatLng } from '@/lib/ops-geo';
import type { CallTarget } from '@/types/calls';
import type { VehicleRemoteAction } from '@/lib/vehicle-remote';

/* ───────────────────────────── tabs ───────────────────────────── */

export type OpsTab<T extends string> = { id: T; label: string; icon?: ReactNode; badge?: ReactNode };

export function OpsTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className = '',
}: {
  tabs: OpsTab<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div className={`ops-switch ${className}`} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          data-tab={t.id}
          className={`ops-switch__tab${value === t.id ? ' is-on' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.icon ? <span className="ops-switch__ico" aria-hidden>{t.icon}</span> : null}
          <span>{t.label}</span>
          {t.badge != null ? <em className="ops-switch__badge">{t.badge}</em> : null}
        </button>
      ))}
    </div>
  );
}

/** Keyed wrapper so switching tabs fades the new body in (respects reduced motion in CSS). */
export function OpsTabBody({ tab, children, className = '' }: { tab: string; children: ReactNode; className?: string }) {
  return (
    <div key={tab} className={`ops-tab-body ${className}`} role="tabpanel">
      {children}
    </div>
  );
}

export function OpsSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="ops-sec">
      <header className="ops-sec__head">
        <h4>{title}</h4>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function OpsEmpty({ children }: { children: ReactNode }) {
  return <p className="ops-none">{children}</p>;
}

/** A control with no backend route: shown, but disabled with a "Not available" tooltip. */
export function NotAvailable({ children, reason = 'Not available' }: { children: ReactNode; reason?: string }) {
  return (
    <button type="button" className="ops-btn ops-btn--na" disabled aria-disabled title={reason}>
      {children}
    </button>
  );
}

export function OpsKv({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="ops-kv">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function priorityTone(p?: string | null) {
  return (p || 'medium').toLowerCase();
}

export function niceLabel(v?: string | null) {
  if (!v) return '';
  const t = v.replaceAll('_', ' ').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ───────────────────────────── units ───────────────────────────── */

export type UnitRow = {
  key: string;
  kind: 'officer' | 'vehicle';
  id: string;
  name: string;
  sub: string;
  status: string;
  available: boolean;
  km: number | null;
  /** ETA text; `est` = computed here from coordinates rather than supplied by the API. */
  eta: string;
  est: boolean;
  /** Officer to POST to /control-room/dispatch/assign (vehicles assign their logged crew). */
  assignOfficerId: string | null;
  point: LatLng | null;
};

const FLEET_AVAILABLE = new Set(['AVAILABLE', 'ON_DUTY']);

/** A vehicle is available when it is on duty, reporting, crewed, and none of its crew is committed elsewhere. */
function fleetAvailable(v: MapFleetVehicle, busyOfficers: Set<string>) {
  const crew = v.crew ?? [];
  return (
    FLEET_AVAILABLE.has((v.status || '').toUpperCase()) &&
    !(v.trackerStatus || '').toUpperCase().includes('OFF') &&
    crew.length > 0 &&
    !crew.some((c) => busyOfficers.has(c.officerId))
  );
}

/**
 * Officers + vehicles around a point.
 * - With dispatch options (incident context) officer distance/ETA come from the dispatch API.
 * - Otherwise (and always for vehicles) distance is haversine from map coordinates, ETA marked est.
 */
export function buildUnitRows(point: LatLng, data: MapCommandData, options?: DispatchOptionsData | null): UnitRow[] {
  const rows: UnitRow[] = [];
  const busy = new Set<string>(
    options?.officers?.length
      ? options.officers.filter((o) => !o.available).map((o) => o.id)
      : data.officers.filter((o) => (o.status || '').toUpperCase() !== 'AVAILABLE').map((o) => o.id),
  );
  if (options?.officers?.length) {
    for (const o of options.officers) {
      rows.push({
        key: `o:${o.id}`,
        kind: 'officer',
        id: o.id,
        name: o.name,
        sub: officerUnitLabel(o) ?? o.zone ?? 'Response officer',
        status: o.status,
        available: o.available,
        km: o.distanceKm,
        eta: o.eta || '—',
        est: false,
        assignOfficerId: o.id,
        point: null,
      });
    }
  } else {
    for (const o of data.officers) {
      const km = haversineKm(point, o);
      rows.push({
        key: `o:${o.id}`,
        kind: 'officer',
        id: o.id,
        name: o.name,
        sub: [o.unitNumber !== o.name ? o.unitNumber : null, o.zone].filter(Boolean).join(' · '),
        status: o.status,
        available: (o.status || '').toUpperCase() === 'AVAILABLE',
        km,
        eta: fmtEstEta(km),
        est: true,
        assignOfficerId: o.id,
        point: { lat: o.lat, lng: o.lng },
      });
    }
  }
  for (const v of data.fleet ?? []) {
    const km = haversineKm(point, v);
    rows.push({
      key: `v:${v.id}`,
      kind: 'vehicle',
      id: v.id,
      name: v.callSign || v.registration,
      sub: [v.teamName || niceLabel(v.vehicleType), v.registration, `${v.crewCount} crew`].filter(Boolean).join(' · '),
      status: v.status,
      available: fleetAvailable(v, busy),
      km,
      eta: fmtEstEta(km),
      est: true,
      assignOfficerId: v.crew?.[0]?.officerId ?? null,
      point: { lat: v.lat, lng: v.lng },
    });
  }
  return rows.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9));
}

export function useDispatchOptions(incidentId: string | null | undefined) {
  const [data, setData] = useState<DispatchOptionsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(incidentId));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!incidentId) {
      setData(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    adminApi
      .get<ApiResponse<DispatchOptionsData>>(`/control-room/dispatch/options/${incidentId}`)
      .then((r) => {
        if (!alive) return;
        setData(r?.data && typeof r.data === 'object' && 'officers' in r.data ? r.data : null);
        setError(null);
      })
      .catch((e) => alive && setError(friendlyErrorMessage(e, 'load')))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [incidentId, tick]);
  return { options: data, error, loading, reload: () => setTick((n) => n + 1) };
}

export async function assignOfficer(incidentId: string, officerId?: string | null) {
  const res = await adminApi.post<ApiResponse<{ officerName?: string }>>('/control-room/dispatch/assign', {
    incidentId,
    ...(officerId ? { officerId } : {}),
  });
  return res?.data?.officerName ?? null;
}

export function UnitList({
  rows,
  incidentId,
  incidentLabel,
  canAssign,
  canDispatch = true,
  onAssigned,
  onFocus,
  limit,
  compact,
  emptyText = 'No units reporting a position.',
}: {
  rows: UnitRow[];
  incidentId?: string | null;
  incidentLabel?: string;
  canAssign: boolean;
  canDispatch?: boolean;
  onAssigned?: (name: string | null) => void;
  onFocus?: (p: LatLng) => void;
  limit?: number;
  compact?: boolean;
  emptyText?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const list = limit ? rows.slice(0, limit) : rows;
  const anyEst = list.some((r) => r.est);

  async function assign(r: UnitRow) {
    if (!incidentId || !r.assignOfficerId) return;
    setBusy(r.key);
    setMsg(null);
    try {
      const name = await assignOfficer(incidentId, r.assignOfficerId);
      setMsg({ ok: true, text: `${name ?? r.name} assigned${incidentLabel ? ` to ${incidentLabel}` : ''}.` });
      onAssigned?.(name);
    } catch (e) {
      setMsg({ ok: false, text: friendlyErrorMessage(e, 'action') });
    } finally {
      setBusy(null);
    }
  }

  if (!list.length) return <OpsEmpty>{emptyText}</OpsEmpty>;

  return (
    <>
      <ul className={`ops-units${compact ? ' ops-units--compact' : ''}`}>
        {list.map((r) => {
          let reason = '';
          if (!incidentId) reason = 'No active incident to assign to';
          else if (!canAssign) reason = 'Your role cannot assign units';
          else if (!canDispatch) reason = 'Incident is closed';
          else if (!r.assignOfficerId) reason = 'No crew logged on this vehicle — Not available';
          else if (!r.available) reason = `${niceLabel(r.status)} — not available`;
          return (
            <li key={r.key} className={`ops-unit${r.available ? ' is-avail' : ''}`}>
              <span className={`ops-unit__kind ops-unit__kind--${r.kind}`} aria-hidden>
                {r.kind === 'officer' ? 'O' : 'V'}
              </span>
              <span className="ops-unit__body">
                <strong>{r.name}</strong>
                <small>
                  {r.sub ? `${r.sub} · ` : ''}
                  <span className={`ops-unit__status${r.available ? ' is-avail' : ''}`}>
                    {r.kind === 'officer' ? officerStatusLabel(r.status) : niceLabel(r.status)}
                  </span>
                </small>
              </span>
              <span className="ops-unit__dist">
                <b>{fmtKm(r.km)}</b>
                <small>{r.eta}</small>
              </span>
              {!compact ? (
                <span className="ops-unit__acts">
                  {onFocus && r.point ? (
                    <button type="button" className="ops-icon-btn" title="Show on map" aria-label={`Show ${r.name} on map`} onClick={() => onFocus(r.point!)}>
                      ◎
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ops-btn ops-btn--xs"
                    disabled={Boolean(reason) || busy != null}
                    title={reason || (r.kind === 'vehicle' ? 'Assign this vehicle’s crew' : 'Assign to incident')}
                    onClick={() => void assign(r)}
                  >
                    {busy === r.key ? '…' : 'Assign'}
                  </button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {msg ? <p className={`ops-msg${msg.ok ? ' is-ok' : ' is-err'}`} role="status">{msg.text}</p> : null}
      {anyEst ? <p className="ops-foot">{EST_FOOTNOTE}</p> : null}
    </>
  );
}

/* ───────────────────────────── cameras ───────────────────────────── */

type CamRow = {
  key: string;
  camera: OpsCamera;
  source: string;
  km: number | null;
  href: string;
};

function camOnline(c: OpsCamera) {
  const s = (c.status || '').toUpperCase();
  return !(s.includes('OFF') || s.includes('FAULT') || s.includes('LOST'));
}

/**
 * CCTV near a point: surveillance-site cameras (site coordinates from the map's properties)
 * plus the dash cameras of the linked vehicle. Interior cameras are excluded (privacy).
 */
export function NearbyCameras({
  point,
  data,
  resources,
  vehicleId,
  fleetId,
  radiusKm = 8,
  limit = 6,
  compact,
}: {
  point: LatLng;
  data: MapCommandData;
  resources: OpsResources;
  vehicleId?: string | null;
  fleetId?: string | null;
  radiusKm?: number;
  limit?: number;
  compact?: boolean;
}) {
  const [onScreen, setOnScreen] = useState<string | null>(() => getCctvMiniPlayer()?.camera.id ?? null);
  useEffect(() => subscribeCctvMiniPlayer(() => setOnScreen(getCctvMiniPlayer()?.camera.id ?? null)), []);

  const { rows, hiddenInterior, far } = useMemo(() => {
    const coords = new Map(data.properties.map((p) => [p.id, { lat: p.lat, lng: p.lng }]));
    const out: CamRow[] = [];
    let hidden = 0;
    let farCount = 0;
    const ownVehicle = vehicleId ? resources.clientVehicles.find((v) => v.id === vehicleId) : null;
    for (const c of ownVehicle?.cameras ?? []) {
      if (c.isInterior) {
        hidden += 1;
        continue;
      }
      out.push({ key: `veh:${c.id}`, camera: c, source: `${ownVehicle!.registration} dash cam`, km: 0, href: `/control-room/dashcam` });
    }
    const unit = fleetId ? resources.fleet.find((f) => f.id === fleetId) : null;
    for (const c of unit?.cameras ?? []) {
      if (c.isInterior) {
        hidden += 1;
        continue;
      }
      out.push({ key: `fleet:${c.id}`, camera: c, source: `${unit!.callSign ?? unit!.registration} dash cam`, km: 0, href: `${CONTROL_ROOM_ROUTES.fleet}?vehicle=${unit!.id}` });
    }
    for (const s of resources.sites) {
      const at = coords.get(s.id);
      if (!at) continue;
      const km = haversineKm(point, at);
      if (km > radiusKm) {
        farCount += (s.cameras ?? []).length;
        continue;
      }
      for (const c of s.cameras ?? []) {
        if (c.isInterior) {
          hidden += 1;
          continue;
        }
        out.push({ key: `site:${s.id}:${c.id}`, camera: c, source: s.name, km, href: `${CONTROL_ROOM_ROUTES.surveillance}?site=${s.id}` });
      }
    }
    out.sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || Number(camOnline(b.camera)) - Number(camOnline(a.camera)));
    return { rows: out, hiddenInterior: hidden, far: farCount };
  }, [data.properties, resources.sites, resources.clientVehicles, resources.fleet, point, vehicleId, fleetId, radiusKm]);

  if (resources.loading && !rows.length) return <OpsEmpty>Loading cameras…</OpsEmpty>;
  if (resources.errors.sites && !rows.length) return <OpsEmpty>Camera directory unavailable ({resources.errors.sites}).</OpsEmpty>;

  const list = rows.slice(0, limit);
  const onlineLive = rows.filter((r) => camOnline(r.camera) && r.camera.isLiveCapable !== false).length;

  return (
    <>
      <p className="ops-caption">
        {rows.length
          ? `${rows.length} camera${rows.length === 1 ? '' : 's'} within ${radiusKm} km · ${onlineLive} live`
          : `No linked CCTV within ${radiusKm} km.`}
        {far ? ` · ${far} further away` : ''}
      </p>
      {list.length ? (
        <ul className={`ops-cams${compact ? ' ops-cams--compact' : ''}`}>
          {list.map((r) => {
            const online = camOnline(r.camera);
            const live = online && r.camera.isLiveCapable !== false;
            const active = onScreen === r.camera.id;
            return (
              <li key={r.key} className={`ops-cam${active ? ' is-on' : ''}${online ? '' : ' is-off'}`}>
                <span className={`ops-cam__dot${online ? ' is-online' : ''}`} aria-hidden />
                <span className="ops-cam__body">
                  <strong>{r.camera.name}</strong>
                  <small>
                    {r.source} · {r.km === 0 ? 'on vehicle' : fmtKm(r.km)} · {online ? niceLabel(r.camera.status) : 'Offline'}
                  </small>
                </span>
                <button
                  type="button"
                  className={`ops-btn ops-btn--xs${active ? ' is-on' : ''}`}
                  disabled={!live}
                  title={live ? (active ? 'Showing in the live player' : 'Open live feed') : online ? 'Live feed not available for this camera' : 'Camera offline'}
                  onClick={() =>
                    openCctvMiniPlayer({
                      id: r.camera.id,
                      name: `${r.camera.name} · ${r.source}`,
                      locationLabel: r.camera.locationLabel ?? r.source,
                      channel: r.camera.channel ?? 1,
                      status: r.camera.status,
                      snapshotUrl: r.camera.snapshotUrl ?? null,
                      isLiveCapable: r.camera.isLiveCapable,
                      isInterior: false,
                      href: r.href,
                    })
                  }
                >
                  {active ? 'On screen' : live ? 'Live' : online ? 'No feed' : 'Offline'}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {hiddenInterior ? <p className="ops-foot">{hiddenInterior} interior camera{hiddenInterior === 1 ? '' : 's'} hidden for privacy.</p> : null}
    </>
  );
}

/** Cameras now live in the right-side camera dock (no duplicate list in the panels). */
export function DockHint() {
  return (
    <div className="ops-dockhint">
      <p className="ops-caption">Live CCTV for this selection is in the camera dock on the right — closest cameras first.</p>
      <button type="button" className="ops-btn ops-btn--primary" onClick={() => window.dispatchEvent(new Event('4ds-cr-camera-dock'))}>
        Show camera dock
      </button>
    </div>
  );
}

/* ───────────────────────────── vehicle security ───────────────────────────── */

type Pending = { action: VehicleRemoteAction; label: string; danger?: boolean };

const MOVING_KMH = 5;
const CONFIRM_Q: Partial<Record<VehicleRemoteAction, string>> = {
  lock: 'Lock vehicle',
  unlock: 'Unlock vehicle',
  horn: 'Sound horn on',
  immobilise: 'Immobilise vehicle',
  release: 'Release immobiliser on',
  panic: 'Trigger panic alarm on',
  clearRecovery: 'Clear recovery mode on',
};
const HOLD_MS = 1000;
/** Immobilise is refused at or above this speed (live from the tracker feed). */
const IMMOB_MAX_KMH = 10;

/** Awareness strip inside the command confirm: dash camera view + live speed. */
function ConfirmVehicleView({ vehicle, record, speed }: { vehicle: MapVehicle; record: OpsClientVehicle | null; speed: number }) {
  const dash = (record?.cameras ?? []).find((c) => !c.isInterior) ?? null;
  const online = dash ? camOnline(dash) : false;
  const demo = isDemoMode();
  return (
    <div className="ops-confirm__view">
      <div className="ops-confirm__cam">
        {!dash ? (
          <span className="ops-confirm__nocam">No dash camera linked</span>
        ) : !online ? (
          <span className="ops-confirm__nocam">Dash camera offline</span>
        ) : demo ? (
          <>
            <video src={DEMO_CLIP_URL} poster={DEMO_CLIP_POSTER} autoPlay muted loop playsInline />
            <span className="ops-confirm__tag">DEMO FEED</span>
          </>
        ) : dash.snapshotUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={dash.snapshotUrl} alt="" />
        ) : (
          <span className="ops-confirm__nocam">Live view not available</span>
        )}
        {dash ? <small className="ops-confirm__camname">{dash.name}</small> : null}
      </div>
      <dl className="ops-confirm__live">
        <dt>Speed</dt>
        <dd className={speed > MOVING_KMH ? 'ops-bad' : 'ops-ok'}>{speed} km/h</dd>
        <dt>Heading</dt>
        <dd className="ops-muted">Not reported</dd>
        <dt>Ignition</dt>
        <dd className="ops-muted">Not reported</dd>
        <dt>Updated</dt>
        <dd>{vehicle.updatedAt ? new Date(vehicle.updatedAt).toLocaleTimeString() : 'live'}</dd>
      </dl>
    </div>
  );
}

/** Press-and-hold command button (~1s fill); early release cancels, a tap shows a hint. */
export function HoldButton({
  children,
  onHeld,
  disabled,
  title,
  danger,
}: {
  children: ReactNode;
  onHeld: () => void;
  disabled?: boolean;
  title?: string;
  danger?: boolean;
}) {
  const [p, setP] = useState(0);
  const [hint, setHint] = useState(false);
  const raf = useRef(0);
  const start = useRef(0);
  const done = useRef(false);
  const stop = useCallback((tap: boolean) => {
    cancelAnimationFrame(raf.current);
    if (!start.current) return;
    const short = performance.now() - start.current < 250;
    start.current = 0;
    setP(0);
    if (tap && short && !done.current) {
      setHint(true);
      window.setTimeout(() => setHint(false), 1400);
    }
  }, []);
  const begin = () => {
    if (disabled || start.current) return;
    done.current = false;
    setHint(false);
    start.current = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - start.current) / HOLD_MS);
      setP(k);
      if (k >= 1) {
        done.current = true;
        start.current = 0;
        setP(0);
        onHeld();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button
      type="button"
      className={`ops-btn ops-hold${danger ? ' ops-btn--danger' : ''}${p > 0 ? ' is-holding' : ''}`}
      style={{ ['--hold' as string]: p }}
      disabled={disabled}
      title={title}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={() => stop(true)}
      onPointerCancel={() => stop(false)}
      onPointerLeave={() => stop(false)}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') stop(true);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="ops-hold__fill" aria-hidden />
      <span className="ops-hold__label">{children}</span>
      {hint ? <span className="ops-hold__hint" role="status">Press and hold</span> : null}
    </button>
  );
}

/**
 * Vehicle security via the existing remote command API
 * (POST /control-room/client-vehicles/:id/remote). Every command needs confirmation;
 * immobilise also needs permission, a linked tracker, and a speed check.
 */
export function VehicleSecurity({
  vehicle,
  record,
  canCommand,
  canImmobilise,
  onChanged,
  compact,
}: {
  vehicle: MapVehicle;
  record: OpsClientVehicle | null;
  canCommand: boolean;
  canImmobilise: boolean;
  onChanged?: () => void;
  compact?: boolean;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    setPending(null);
    setResult(null);
    setAck(false);
  }, [vehicle.id]);

  const trackerLinked = record?.trackerLinked ?? null;
  const online = !(vehicle.trackerStatus || '').toUpperCase().match(/OFF|NO_SIGNAL|LOST/);
  const immobiliserOn = record?.immobiliserOn ?? Boolean(vehicle.immobiliserOn);
  const doorsLocked = record?.doorsLocked ?? vehicle.doorsLocked ?? true;
  const recovery = Boolean(record?.theftRecovery ?? vehicle.theftRecovery);
  const emergency = record?.emergencyStatus ?? vehicle.emergencyStatus ?? null;
  const speed = Math.round(vehicle.speed || 0);
  const moving = speed > MOVING_KMH;
  const immobBlocked = speed >= IMMOB_MAX_KMH;
  const hwSupported = trackerLinked === true && online;

  let immobReason = '';
  if (!canImmobilise) immobReason = 'Your role cannot immobilise vehicles';
  else if (trackerLinked === false) immobReason = 'No immobiliser relay linked to this tracker';
  else if (trackerLinked == null) immobReason = 'Hardware support unknown — Not available';
  else if (!online) immobReason = 'Tracker offline — command cannot be delivered';
  const cmdReason = !canCommand ? 'Your role cannot send vehicle commands' : !hwSupported ? 'Tracker not linked or offline' : '';

  async function run() {
    if (!pending) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await adminApi.post<ApiResponse<{ message?: string }>>(`/control-room/client-vehicles/${vehicle.id}/remote`, {
        action: pending.action,
      });
      setResult({ ok: true, text: res?.data?.message ?? `${pending.label} sent.` });
      setPending(null);
      setAck(false);
      onChanged?.();
    } catch (e) {
      setResult({ ok: false, text: friendlyErrorMessage(e, 'action') });
    } finally {
      setBusy(false);
    }
  }

  const ask = (p: Pending) => {
    setResult(null);
    setAck(false);
    setPending(p);
  };

  return (
    <div className={`ops-sec-veh${compact ? ' is-compact' : ''}`}>
      <OpsKv
        rows={[
          ['Vehicle', `${[vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle'}${vehicle.color ? ` · ${vehicle.color}` : ''}`],
          ['Registration', vehicle.registration],
          ['Tracker', <span key="t" className={online ? 'ops-ok' : 'ops-bad'}>{online ? 'Online' : 'Offline'}{trackerLinked === false ? ' · not linked' : trackerLinked ? ' · linked' : ''}</span>],
          ['Speed', `${speed} km/h`],
          ['Ignition', <span key="i" className="ops-muted" title="This tracker does not report ignition state">Not reported</span>],
          ['Immobiliser', hwSupported ? (immobiliserOn ? <span key="m" className="ops-bad">Engaged</span> : 'Available · off') : 'Not supported'],
          ['Doors', doorsLocked ? 'Locked' : 'Unlocked'],
          ['Alarm', recovery || emergency ? <span key="a" className="ops-bad">{niceLabel(emergency || 'Recovery')} · recovery mode</span> : 'No active alarm'],
        ]}
      />
      <div className="ops-cmds" role="group" aria-label="Vehicle security commands">
        <HoldButton disabled={Boolean(cmdReason) || busy} title={cmdReason || 'Press and hold to lock doors'} onHeld={() => ask({ action: 'lock', label: 'Lock doors' })}>
          Lock
        </HoldButton>
        <HoldButton disabled={Boolean(cmdReason) || busy} title={cmdReason || 'Press and hold to unlock doors'} onHeld={() => ask({ action: 'unlock', label: 'Unlock doors' })}>
          Unlock
        </HoldButton>
        <HoldButton disabled={Boolean(cmdReason) || busy} title={cmdReason || 'Press and hold to sound the horn'} onHeld={() => ask({ action: 'horn', label: 'Sound horn' })}>
          Horn
        </HoldButton>
        {immobiliserOn ? (
          <HoldButton disabled={Boolean(immobReason) || busy} title={immobReason || 'Press and hold to release the immobiliser'} onHeld={() => ask({ action: 'release', label: 'Release immobiliser' })}>
            Release
          </HoldButton>
        ) : (
          <HoldButton
            danger
            disabled={Boolean(immobReason) || busy}
            title={immobReason || 'Press and hold to immobilise'}
            onHeld={() => ask({ action: 'immobilise', label: 'Immobilise vehicle', danger: true })}
          >
            Immobilise
          </HoldButton>
        )}
        <HoldButton danger disabled={Boolean(cmdReason) || busy} title={cmdReason || 'Press and hold to trigger the vehicle panic alarm'} onHeld={() => ask({ action: 'panic', label: 'Panic alarm', danger: true })}>
          Panic
        </HoldButton>
        {recovery ? (
          <HoldButton disabled={!canCommand || busy} title={!canCommand ? 'Your role cannot send vehicle commands' : 'Press and hold to clear recovery mode'} onHeld={() => ask({ action: 'clearRecovery', label: 'Clear recovery' })}>
            Clear recovery
          </HoldButton>
        ) : null}
      </div>
      {immobReason && !immobiliserOn ? <p className="ops-foot">Immobilise: {immobReason}.</p> : null}

      {pending && typeof document !== 'undefined' ? createPortal(
        <div className="ops-confirm-pop" onMouseDown={(e) => e.target === e.currentTarget && !busy && setPending(null)}>
        <div className={`ops-confirm${pending.danger ? ' is-danger' : ''}`} role="alertdialog" aria-modal="true" aria-label={`Confirm ${pending.label}`}>
          <strong>{CONFIRM_Q[pending.action] ?? pending.label} {vehicle.registration}?</strong>
          <ConfirmVehicleView vehicle={vehicle} record={record} speed={speed} />
          {pending.action === 'immobilise' ? (
            <>
              {immobBlocked ? (
                <p className="ops-bad ops-confirm__block" role="alert">
                  Vehicle moving at {speed} km/h — immobilise blocked until speed is below {IMMOB_MAX_KMH} km/h
                </p>
              ) : moving ? (
                <p className="ops-warn">Vehicle reports {speed} km/h. Only immobilise under a controlled-stop protocol.</p>
              ) : (
                <p>Safety check passed: vehicle reports {speed} km/h (stationary).</p>
              )}
              <label className="ops-ack">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                {moving ? 'I confirm a controlled stop is in place' : 'I confirm the owner/SAPS authorised this'}
              </label>
            </>
          ) : (
            <p>This sends a live command to the vehicle’s tracker.</p>
          )}
          <div className="ops-confirm__row">
            <button type="button" className="ops-btn" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className={`ops-btn ${pending.danger ? 'ops-btn--danger' : 'ops-btn--primary'}`}
              disabled={busy || (pending.action === 'immobilise' && (!ack || immobBlocked))}
              onClick={() => void run()}
            >
              {busy ? 'Sending…' : 'Confirm'}
            </button>
          </div>
        </div>
        </div>,
        document.body,
      ) : null}
      {result ? (
        <p className={`ops-msg${result.ok ? ' is-ok' : ' is-err'}`} role="status">
          {result.ok ? 'Vehicle API: ' : 'Command failed: '}
          {result.text}
        </p>
      ) : null}
    </div>
  );
}

/* ───────────────────────────── contacts ───────────────────────────── */

export type OpsContact = { role: string; name: string; display: string | null; target: CallTarget | null };

/** One labelled row per party — App call / WhatsApp / Phone from the existing call service. */
export function ContactsSection({ contacts }: { contacts: OpsContact[] }) {
  return (
    <ul className="ops-contacts">
      {contacts.map((c) => (
        <li key={`${c.role}:${c.name}`} className="ops-contact">
          <span className="ops-contact__who">
            <small>{c.role}</small>
            <strong>{c.name}</strong>
            <span>{c.display ?? 'No number on file'}</span>
          </span>
          <span className="ops-contact__acts">
            {c.target && (c.target.phone || c.target.userId) ? (
              <CallActions compact showLabels target={c.target} />
            ) : (
              <NotAvailable reason="No number on file — Not available">Call</NotAvailable>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function fleetForOfficer(data: MapCommandData, officerId?: string | null) {
  if (!officerId) return null;
  return (data.fleet ?? []).find((v) => v.crew?.some((c) => c.officerId === officerId)) ?? null;
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MapCommandData } from './map-types';
import type { OpsCamera, OpsResources } from '@/hooks/useOpsResources';
import { useDragPosition } from '@/hooks/useDragPosition';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import { DEMO_CLIP_POSTER, DEMO_CLIP_URL } from '@/lib/nexus-demo/fleet';
import { fmtKm, haversineKm, type LatLng } from '@/lib/ops-geo';

/** Fired by the bottom panel / popup Cameras shortcuts to open or focus the dock. */
export const CAMERA_DOCK_EVENT = '4ds-cr-camera-dock';
export function openCameraDock() {
  window.dispatchEvent(new Event(CAMERA_DOCK_EVENT));
}

export type CameraDockContext = {
  key: string;
  kind: 'incident' | 'vehicle' | 'fleet' | 'site' | 'officer' | 'client';
  title: string;
  sub?: string;
  tone?: 'critical' | 'warn' | 'ok';
  point: LatLng;
  vehicleId?: string | null;
  fleetId?: string | null;
  siteId?: string | null;
};

type Cat = 'perimeter' | 'traffic' | 'buildings' | 'incidents' | 'nearby';
const CAT_LABEL: Record<Cat | 'all', string> = {
  all: 'All',
  perimeter: 'Perimeter',
  traffic: 'Traffic',
  buildings: 'Buildings',
  incidents: 'Incidents',
  nearby: 'Nearby',
};

export type DockCam = {
  key: string;
  camera: OpsCamera;
  source: string;
  type: string;
  km: number | null;
  siteId: string | null;
  at: LatLng | null;
  dash: boolean;
  cats: Set<Cat>;
};

const PERIMETER_RE = /gate|perimeter|fence|boundary|wall|driveway|entrance|yard|garden|parking|lot|road|street/i;
const RADIUS_KM = 8;
const NEARBY_KM = 2;
const MAX_FEEDS = 6;

function camOnline(c: OpsCamera) {
  return !/OFF|FAULT|LOST/i.test(c.status || '');
}

/** Cameras relevant to the context, closest first, from the existing surveillance / vehicle / fleet data. */
export function buildDockCameras(ctx: CameraDockContext, data: MapCommandData, resources: OpsResources): DockCam[] {
  const coords = new Map(data.properties.map((p) => [p.id, { lat: p.lat, lng: p.lng }]));
  const out: DockCam[] = [];
  const isIncident = ctx.kind === 'incident';
  const veh = ctx.vehicleId ? resources.clientVehicles.find((v) => v.id === ctx.vehicleId) : null;
  for (const c of veh?.cameras ?? []) {
    if (c.isInterior) continue;
    const cats = new Set<Cat>(['traffic']);
    if (isIncident) cats.add('incidents');
    out.push({ key: `veh:${c.id}`, camera: c, source: veh!.registration, type: 'Dash cam', km: 0, siteId: null, at: ctx.point, dash: true, cats });
  }
  const unit = ctx.fleetId ? resources.fleet.find((f) => f.id === ctx.fleetId) : null;
  for (const c of unit?.cameras ?? []) {
    if (c.isInterior) continue;
    out.push({ key: `fleet:${c.id}`, camera: c, source: unit!.callSign ?? unit!.registration ?? 'Unit', type: 'Dash cam', km: 0, siteId: null, at: ctx.point, dash: true, cats: new Set<Cat>(['traffic']) });
  }
  for (const s of resources.sites) {
    const at = coords.get(s.id) ?? null;
    const own = ctx.siteId === s.id;
    const km = own ? 0 : at ? haversineKm(ctx.point, at) : null;
    if (!own && (km == null || km > RADIUS_KM)) continue;
    for (const c of s.cameras ?? []) {
      if (c.isInterior) continue;
      const cats = new Set<Cat>();
      cats.add(PERIMETER_RE.test(`${c.name} ${c.locationLabel ?? ''}`) ? 'perimeter' : 'buildings');
      if (!own && km != null && km <= NEARBY_KM) cats.add('nearby');
      if (isIncident && km != null && km <= 0.5) cats.add('incidents');
      out.push({ key: `site:${s.id}:${c.id}`, camera: c, source: s.name, type: cats.has('perimeter') ? 'Perimeter' : 'Building', km, siteId: s.id, at, dash: false, cats });
    }
  }
  out.sort((a, b) => (a.km ?? 99) - (b.km ?? 99) || Number(camOnline(b.camera)) - Number(camOnline(a.camera)));
  return out;
}

function Stage({ cam, demo, small }: { cam: DockCam; demo: boolean; small?: boolean }) {
  if (!camOnline(cam.camera)) return <div className="cdock__off">Camera offline</div>;
  if (cam.camera.isLiveCapable === false) return <div className="cdock__off">No live stream</div>;
  if (demo || cam.camera.streamUrl === 'demo') {
    return (
      <>
        {cam.dash ? (
          <video src={DEMO_CLIP_URL} poster={DEMO_CLIP_POSTER} autoPlay muted loop playsInline />
        ) : (
          <div className="cctv-mini__sim cdock__sim">
            <span className="cctv-mini__noise" />
            <span className="cctv-mini__scan" />
          </div>
        )}
        {!small ? <span className="cdock__demo">DEMO FEED</span> : null}
      </>
    );
  }
  if (cam.camera.snapshotUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={cam.camera.snapshotUrl} alt="" />;
  }
  return <div className="cdock__off">Preview not available</div>;
}

function useClock() {
  const [t, setT] = useState('');
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString('en-ZA', { hour12: false }));
    f();
    const id = window.setInterval(f, 1000);
    return () => window.clearInterval(id);
  }, []);
  return t;
}

export function CameraDock({
  ctx,
  data,
  resources,
  minimised,
  onMinimise,
  onClose,
  onFocusCamera,
  onSelectedChange,
}: {
  ctx: CameraDockContext;
  data: MapCommandData;
  resources: OpsResources;
  minimised: boolean;
  onMinimise: (v: boolean) => void;
  onClose: () => void;
  onFocusCamera: (cam: DockCam) => void;
  /** Keys of the cameras in the layout, main first (map highlights). */
  onSelectedChange?: (cams: DockCam[]) => void;
}) {
  const demo = isDemoMode();
  const clock = useClock();
  const move = useDragPosition<HTMLElement>('4ds-cr-camera-dock-pos');
  const cams = useMemo(
    () => buildDockCameras(ctx, data, resources),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.key, ctx.point.lat, ctx.point.lng, ctx.vehicleId, ctx.fleetId, ctx.siteId, data.properties, resources.sites, resources.clientVehicles, resources.fleet],
  );
  const byKey = useMemo(() => new Map(cams.map((c) => [c.key, c])), [cams]);
  const [tab, setTab] = useState<'live' | 'list'>('live');
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [feeds, setFeeds] = useState<string[]>([]);
  const lastCtx = useRef('');

  // New context → auto-populate with the closest online cameras (keep layout if same context).
  useEffect(() => {
    if (lastCtx.current === ctx.key && feeds.every((k) => byKey.has(k))) return;
    lastCtx.current = ctx.key;
    const online = cams.filter((c) => camOnline(c.camera));
    setFeeds((online.length ? online : cams).slice(0, 3).map((c) => c.key));
    setCat('all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.key, cams, byKey]);

  const layout = feeds.map((k) => byKey.get(k)).filter((c): c is DockCam => Boolean(c));
  useEffect(() => {
    onSelectedChange?.(layout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeds.join('|'), cams]);

  const cats = (['perimeter', 'traffic', 'buildings', 'incidents', 'nearby'] as Cat[]).filter((c) => cams.some((x) => x.cats.has(c)));
  const listed = cat === 'all' ? cams : cams.filter((c) => c.cats.has(cat));

  const toMain = (k: string) => setFeeds((f) => [k, ...f.filter((x) => x !== k)].slice(0, MAX_FEEDS));
  const add = (k: string) => setFeeds((f) => (f.includes(k) ? f : [...f, k].slice(-MAX_FEEDS)));
  const remove = (k: string) => setFeeds((f) => f.filter((x) => x !== k));
  const fullscreen = (el: HTMLElement | null) => void el?.requestFullscreen?.().catch(() => undefined);
  const pick = (c: DockCam) => {
    if (feeds.includes(c.key)) toMain(c.key);
    else add(c.key);
    onFocusCamera(c);
  };

  const n = layout.length;
  const grid = n <= 1 ? 'one' : n === 2 ? 'two' : n === 3 ? 'three' : n === 4 ? 'four' : 'many';
  const liveCount = cams.filter((c) => camOnline(c.camera)).length;

  const card = (c: DockCam, compact?: boolean) => {
    const on = camOnline(c.camera);
    const inLayout = feeds.includes(c.key);
    return (
      <li key={c.key} className={`cdock__card${inLayout ? ' is-in' : ''}${on ? '' : ' is-off'}`}>
        <button type="button" className="cdock__card-main" onClick={() => pick(c)} title={inLayout ? 'Swap into main view' : 'Add to live view'}>
          <span className="cdock__thumb">
            <Stage cam={c} demo={demo} small />
          </span>
          <span className="cdock__card-txt">
            <strong>{c.camera.name}</strong>
            <small>
              <i className={`cdock__dot${on ? (/REC/i.test(c.camera.status) ? ' is-rec' : ' is-on') : ''}`} />
              {on ? (/REC/i.test(c.camera.status) ? 'Recording' : 'Online') : 'Offline'} · {c.km == null ? '—' : c.km === 0 ? (c.dash ? 'on vehicle' : 'on site') : fmtKm(c.km)}
            </small>
            {!compact ? (
              <small className="cdock__muted">
                {c.type} · {c.source}
                {c.camera.locationLabel ? ` · ${c.camera.locationLabel}` : ''}
              </small>
            ) : null}
          </span>
        </button>
        {inLayout ? (
          <button type="button" className="cdock__mini-btn" onClick={() => remove(c.key)} aria-label={`Remove ${c.camera.name} from view`} title="Remove from view">
            ×
          </button>
        ) : (
          <button type="button" className="cdock__mini-btn" onClick={() => pick(c)} aria-label={`Add ${c.camera.name}`} title="Add to live view" disabled={!on}>
            ▶
          </button>
        )}
      </li>
    );
  };

  return (
    <aside
      ref={move.ref}
      style={move.style}
      className={`cdock${minimised ? ' is-min' : ''}`}
      aria-label={`Cameras · ${ctx.title}`}
    >
      <header className="cdock__head" {...move.handleProps}>
        <span className={`cdock__icon cdock__icon--${ctx.tone ?? 'ok'}`} aria-hidden>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 7h12v10H3z" />
            <path d="m15 11 6-3v8l-6-3" />
          </svg>
        </span>
        <span className="cdock__title">
          <strong>{ctx.title}</strong>
          <small>
            <i className={`cdock__dot cdock__dot--${ctx.tone ?? 'ok'}`} />
            {ctx.sub ?? 'Live surveillance'}
          </small>
        </span>
        <span className="cdock__chip">{cams.length} camera{cams.length === 1 ? '' : 's'}</span>
        <button type="button" className="cdock__hbtn" onClick={() => onMinimise(!minimised)} aria-label={minimised ? 'Restore camera dock' : 'Minimise camera dock'} title={minimised ? 'Restore' : 'Minimise'}>
          {minimised ? '▴' : '▾'}
        </button>
        <button type="button" className="cdock__hbtn" onClick={onClose} aria-label="Close camera dock" title="Close">
          ×
        </button>
      </header>
      {minimised ? null : (
        <>
          <div className="cdock__tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'live'} className={tab === 'live' ? 'is-on' : ''} onClick={() => setTab('live')}>
              Live view
            </button>
            <button type="button" role="tab" aria-selected={tab === 'list'} className={tab === 'list' ? 'is-on' : ''} onClick={() => setTab('list')}>
              Camera list · {cams.length}
            </button>
          </div>
          <div className="cdock__body">
            {tab === 'live' ? (
              <>
                {n ? (
                  <div className={`cdock__grid cdock__grid--${grid}`}>
                    {layout.map((c, i) => {
                      const on = camOnline(c.camera);
                      const rec = on && /REC/i.test(c.camera.status);
                      return (
                        <div key={c.key} className={`cdock__tile${i === 0 ? ' is-main' : ''}`} data-cam={c.key}>
                          <Stage cam={c} demo={demo} small={i > 0 && n > 2} />
                          <span className={`cdock__badge${on ? '' : ' is-off'}`}>
                            <i />
                            {on ? (rec ? 'REC' : 'LIVE') : 'OFFLINE'}
                          </span>
                          {i === 0 ? <span className="cdock__time">{clock}</span> : null}
                          <span className="cdock__label">
                            <strong>{c.camera.name}</strong>
                            <small>
                              {c.source}
                              {c.km ? ` · ${fmtKm(c.km)}` : ''}
                            </small>
                          </span>
                          <span className="cdock__ctrls">
                            {i > 0 ? (
                              <button type="button" onClick={() => toMain(c.key)} title="Swap to main" aria-label={`Swap ${c.camera.name} to main`}>
                                ⇄
                              </button>
                            ) : null}
                            <button type="button" onClick={(e) => fullscreen((e.currentTarget.closest('.cdock__tile') as HTMLElement) ?? null)} title="Fullscreen" aria-label={`Fullscreen ${c.camera.name}`}>
                              ⤢
                            </button>
                            <button type="button" onClick={() => remove(c.key)} title="Remove from view" aria-label={`Remove ${c.camera.name}`}>
                              ×
                            </button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="cdock__empty">
                    {resources.loading ? 'Loading cameras…' : cams.length ? 'No cameras in the view — add one below.' : `No linked cameras within ${RADIUS_KM} km.`}
                  </p>
                )}
                {cams.length ? (
                  <>
                    <div className="cdock__sub">
                      <strong>Nearby cameras</strong>
                      <button type="button" className="cdock__link" onClick={() => setTab('list')}>
                        View all →
                      </button>
                    </div>
                    <ul className="cdock__list">{cams.filter((c) => !feeds.includes(c.key)).slice(0, 4).map((c) => card(c, true))}</ul>
                  </>
                ) : null}
              </>
            ) : (
              <>
                {cats.length ? (
                  <div className="cdock__cats" role="group" aria-label="Camera categories">
                    {(['all', ...cats] as (Cat | 'all')[]).map((k) => (
                      <button key={k} type="button" className={cat === k ? 'is-on' : ''} onClick={() => setCat(k)}>
                        {CAT_LABEL[k]}
                        <small>{k === 'all' ? cams.length : cams.filter((c) => c.cats.has(k)).length}</small>
                      </button>
                    ))}
                  </div>
                ) : null}
                <ul className="cdock__list">{listed.map((c) => card(c))}</ul>
                {!listed.length ? <p className="cdock__empty">No cameras in this category.</p> : null}
              </>
            )}
          </div>
          <footer className="cdock__foot">
            {liveCount}/{cams.length} online · within {RADIUS_KM} km · interior cameras hidden
            {demo ? ' · demo footage' : ''}
          </footer>
        </>
      )}
    </aside>
  );
}

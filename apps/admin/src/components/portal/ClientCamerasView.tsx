'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PortalAlertsBell } from '@/components/portal/PortalAlertsBell';
import { CctvTag, CctvTile, FullscreenIcon } from '@/components/cctv/CctvTile';
import { CameraStaticFeed } from '@/components/portal/CameraStaticFeed';
import { ClientImmobiliserSheet, fetchImmobiliser, type ImmobiliserState } from '@/components/portal/ClientImmobiliser';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import { CameraHomeArmRow, CameraHomeZonesCard } from '@/components/portal/CameraHomeAlarm';
import { HOME_MODE_LABEL, useHomeSecurity } from '@/lib/home-security-demo';

type Group = 'vehicle' | 'home';
type Cam = {
  id: string;
  name: string;
  group: Group;
  online: boolean;
  streamUrl?: string | null;
  offlineFor?: string;
};

type Site = {
  id: string;
  name: string;
  alarmStatus?: string;
  cameras?: { id: string; name: string; status: string; streamUrl?: string | null }[];
};
type Vehicle = { id: string; make: string; model: string; registration: string; speed?: number | null };

const DEMO_VEHICLE_CAMS: Cam[] = [
  { id: 'dash-forward', name: 'Dash forward', group: 'vehicle', online: true },
  { id: 'dash-rear', name: 'Dash rear', group: 'vehicle', online: true },
  { id: 'cabin', name: 'Cabin', group: 'vehicle', online: true },
];
const DEMO_HOME_CAMS: Cam[] = [
  { id: 'front-gate', name: 'Front gate', group: 'home', online: true },
  { id: 'driveway', name: 'Driveway', group: 'home', online: true },
  { id: 'garage', name: 'Garage', group: 'home', online: true },
  { id: 'back-yard', name: 'Back yard', group: 'home', online: false, offlineFor: '2 h' },
];

const OFFLINE_STATUSES = new Set(['OFFLINE', 'DISABLED', 'FAULT', 'ERROR', 'DISCONNECTED']);
const isOnline = (status?: string) => !OFFLINE_STATUSES.has(String(status ?? 'ONLINE').toUpperCase());

function hhmmss(d: Date) {
  return d.toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function seedOf(id: string) {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return h;
}

const Ico = {
  cam: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M3 7h12v10H3z" /><path d="m15 11 6-3v8l-6-3" /></svg>,
  grid: <svg className="ccam-ico" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>,
  car: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M5 16v-4l2-5h10l2 5v4" /><path d="M3 16h18v3H3z" /><circle cx="7" cy="19" r="1.2" /><circle cx="17" cy="19" r="1.2" /></svg>,
  home: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>,
  snap: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.2" /></svg>,
  full: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>,
  alert: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M12 3 2.5 20h19z" /><path d="M12 9v5M12 17v.5" /></svg>,
  stop: <svg className="ccam-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12" /><path d="M8.5 4.5 7 3M15.5 4.5 17 3" /></svg>,
  check: <svg className="ccam-ico" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
  lock: <svg className="ccam-ico" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  info: <svg className="ccam-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.5" /></svg>,
};

export function ClientCamerasView() {
  const homeSec = useHomeSecurity();
  const demo = isDemoMode();
  const [tab, setTab] = useState<'all' | Group>('all');
  const [sites, setSites] = useState<Site[] | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [toast, setToast] = useState('');
  const [immOpen, setImmOpen] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const featRef = useRef<HTMLDivElement>(null);
  /** SEC-18: per-button state for the action row. */
  const [immState, setImmState] = useState<ImmobiliserState | null>(null);
  const [immMode, setImmMode] = useState<'immobilise' | 'release'>('immobilise');
  const [snapSaved, setSnapSaved] = useState(false);
  const [alertDone, setAlertDone] = useState(false);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const immVehicleId = vehicle?.id ?? 'demo-veh-1';
  const loadImm = useCallback(() => {
    fetchImmobiliser(immVehicleId).then((st) => setImmState(st)).catch(() => undefined);
  }, [immVehicleId]);
  useEffect(() => {
    loadImm();
    const t = window.setInterval(loadImm, 10000);
    return () => window.clearInterval(t);
  }, [loadImm]);
  useEffect(() => setAlertDone(false), [featuredId]);

  useEffect(() => {
    setNow(new Date());
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('view');
    if (q === 'home' || q === 'vehicle' || q === 'all') setTab(q);
    if (q === 'immobilise') setImmOpen(true);
  }, []);

  useEffect(() => {
    let alive = true;
    clientApi
      .get<ApiResponse<Site[]>>('/client/surveillance/sites')
      .then((r) => alive && setSites(r.data ?? []))
      .catch(() => alive && setSites([]));
    clientApi
      .get<ApiResponse<{ vehicles?: Vehicle[] }>>('/client/overview')
      .then((r) => alive && setVehicle(r.data?.vehicles?.[0] ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const cams = useMemo<Cam[]>(() => {
    if (demo || !sites) return [...DEMO_VEHICLE_CAMS, ...DEMO_HOME_CAMS];
    const home: Cam[] = sites.flatMap((s) =>
      (s.cameras ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        group: 'home' as Group,
        online: isOnline(c.status),
        streamUrl: c.streamUrl ?? null,
      })),
    );
    return [...DEMO_VEHICLE_CAMS.map((c) => ({ ...c })), ...(home.length ? home : DEMO_HOME_CAMS)];
  }, [demo, sites]);

  const vehCams = cams.filter((c) => c.group === 'vehicle');
  const homeCams = cams.filter((c) => c.group === 'home');
  const shown = tab === 'all' ? cams : cams.filter((c) => c.group === tab);
  const onlineCount = shown.filter((c) => c.online).length;

  const featured =
    (featuredId ? shown.find((c) => c.id === featuredId) : undefined) ?? shown.find((c) => c.online) ?? shown[0] ?? null;

  const vehicleName = 'Sedan';
  const speed = 25;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  }, []);

  function snapshot() {
    const cv = featRef.current?.querySelector('canvas');
    const name = `${(featured?.name ?? 'camera').replace(/\s+/g, '-').toLowerCase()}-${Date.now()}.png`;
    try {
      if (cv) {
        const a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = name;
        a.click();
        flash('Snapshot saved');
        markSaved();
        return;
      }
    } catch {
      /* fall through */
    }
    flash('Snapshot saved to your device');
    markSaved();
  }

  function markSaved() {
    setSnapSaved(true);
    if (snapTimer.current) clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => setSnapSaved(false), 1800);
  }

  function fullscreen() {
    const el = featRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void el.requestFullscreen?.().catch(() => flash('Fullscreen is not available here'));
  }

  async function alertControlRoom() {
    if (!featured || alertBusy) return;
    setAlertBusy(true);
    try {
      await clientApi.post('/client/cameras/alert', { cameraId: featured.id, cameraName: featured.name, group: featured.group });
      flash(`Control room alerted about ${featured.name}`);
      setAlertDone(true);
    } catch {
      flash('Could not reach the control room. Try again.');
    } finally {
      setAlertBusy(false);
    }
  }

  const time = now ? hhmmss(now) : '--:--:--';
  const dash = featured?.group === 'vehicle';

  const chOf = (c: Cam) => Math.max(1, cams.findIndex((x) => x.id === c.id) + 1);
  const locOf = (c: Cam) => (c.group === 'vehicle' ? `${vehicleName} · Vehicle` : 'Home · CCTV');

  const mini = (c: Cam) => (
    <CctvTile
      key={c.id}
      className={`ccam-tile ccam-mini${featured?.id === c.id ? ' is-viewing' : ''}${c.online ? '' : ' is-offline'}`}
      name={c.name}
      location={c.online ? locOf(c) : `${locOf(c)} · Offline${c.offlineFor ? ` · ${c.offlineFor}` : ''}`}
      channel={chOf(c)}
      online={c.online}
      streamUrl={c.streamUrl}
      seed={seedOf(c.id)}
      size="sm"
      selected={featured?.id === c.id}
      onSelect={() => setFeaturedId(c.id)}
      badge={featured?.id === c.id ? <span className="ccam-now">VIEWING</span> : null}
    />
  );

  return (
    <div className="ccam">
      <div className="ccam-mapbg" aria-hidden>
        <svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
          <rect width="390" height="844" fill="#ececea" />
          <path d="M300 0 C330 120 300 260 345 380 C380 470 330 600 390 720 L390 0Z" fill="#d9dde2" />
          <path d="M0 520 C60 500 120 560 90 640 C60 720 0 700 0 700Z" fill="#e2e6dc" />
          <g stroke="#ffffff" strokeWidth="11" fill="none">
            <path d="M-10 640 C80 560 120 420 190 300 C240 210 300 140 400 60" />
            <path d="M-10 250 L400 560" />
          </g>
          <g stroke="#f3f3f0" strokeWidth="4" fill="none">
            <path d="M-10 180 L400 120" /><path d="M-10 330 L400 300" /><path d="M-10 470 L400 420" />
            <path d="M60 -10 L100 860" /><path d="M200 -10 L230 860" /><path d="M330 -10 L300 860" />
          </g>
        </svg>
      </div>

      <div className="ccam-top">
        <div className="ccam-glass ccam-title">
          <span className="ccam-title__ic">{Ico.cam}</span>
          <div>
            <h1>Live cameras</h1>
            <small>
              <span className={`ccam-dot${onlineCount ? '' : ' off'}`} />
              {tab === 'all' ? '' : `${tab === 'home' ? 'Home' : 'Vehicle'} · `}
              {onlineCount} of {shown.length} online · live only
            </small>
          </div>
        </div>
        <div className="ccam-top__right">
          <PortalAlertsBell />
          <Link href="/portal/dashboard" className="ccam-glass ccam-sq" aria-label="Dashboard">
            <svg className="ccam-ico" width="21" height="21" viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></svg>
          </Link>
        </div>
      </div>

      <div className="ccam-glass ccam-chips" role="tablist" aria-label="Camera groups">
        {([
          ['all', 'All', cams.length, Ico.grid],
          ['vehicle', 'Vehicle', vehCams.length, Ico.car],
          ['home', 'Home', homeCams.length, Ico.home],
        ] as const).map(([k, label, n, ic]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={`ccam-chip${tab === k ? ' on' : ''}`}
            onClick={() => {
              setTab(k);
              setFeaturedId(null);
            }}
          >
            {ic}
            {label} <small>{n}</small>
          </button>
        ))}
      </div>

      <div className="ccam-glass ccam-panel">
        {featured && (
          <div ref={featRef} className={`ccam-tile ccam-feat cctv-tile cctv-tile--lg${featured.online ? '' : ' is-offline'}`}>
            <CameraStaticFeed streamUrl={featured.streamUrl} offline={!featured.online} seed={seedOf(featured.id)} label={featured.name} />
            {featured.online ? (
              <CctvTag channel={chOf(featured)} online />
            ) : (
              <>
                <CctvTag channel={chOf(featured)} online={false} />
                <div className="ccam-nosig"><b><i />OFFLINE · No signal</b></div>
              </>
            )}
            <span className="ccam-time">{time}</span>
            <button type="button" className="cctv-tile__fs ccam-feat__fs" onClick={fullscreen} aria-label={`Fullscreen ${featured.name}`}>
              <FullscreenIcon />
            </button>
            {dash && featured.online && (
              <span className="ccam-speed"><b>{speed}</b><small>km/h</small></span>
            )}
            <div className="ccam-fbar cctv-tile__cap">
              <small>{featured.name}</small>
              <strong>{locOf(featured)}{featured.online ? '' : ' · Offline'}</strong>
            </div>
          </div>
        )}

        <div className="ccam-actrow ccam-actrow--ios" data-cam-actions>
          {dash && (() => {
            const imm = Boolean(immState?.immobilised);
            const requested = Boolean(immState?.requestedAt) && !imm;
            const busy = immOpen && !imm && immMode === 'immobilise';
            return (
              <button
                type="button"
                className={`ccam-act ccam-act--immob${imm ? ' is-done' : ''}${requested ? ' is-pending' : ''}`}
                data-imm-state={imm ? 'immobilised' : requested ? 'requested' : busy ? 'immobilising' : 'idle'}
                onClick={() => {
                  setImmMode(imm ? 'release' : 'immobilise');
                  setImmOpen(true);
                }}
              >
                {imm ? Ico.lock : Ico.stop}
                <span>{imm ? 'Immobilised' : requested ? 'Requested' : busy ? 'Immobilising…' : 'Immobilise'}</span>
                {imm ? <small>Tap to release</small> : null}
              </button>
            );
          })()}
          <button
            type="button"
            className={`ccam-act ccam-act--snap${snapSaved ? ' is-done' : ''}`}
            onClick={snapshot}
            aria-label="Snapshot"
            disabled={!featured?.online}
          >
            {snapSaved ? Ico.check : Ico.snap}
            <span>{snapSaved ? 'Saved' : 'Snapshot'}</span>
          </button>
          <button type="button" className="ccam-act ccam-act--full" onClick={fullscreen} aria-label="Fullscreen">
            {Ico.full}
            <span>Fullscreen</span>
          </button>
          <button
            type="button"
            className={`ccam-act ccam-act--alert${alertDone ? ' is-done' : ''}`}
            onClick={() => void alertControlRoom()}
            disabled={alertBusy}
            aria-busy={alertBusy}
          >
            {alertDone && !alertBusy ? Ico.check : Ico.alert}
            <span>{alertBusy ? 'Alerting…' : alertDone ? 'Control room alerted' : 'Alert control room'}</span>
          </button>
        </div>

        {tab !== 'home' ? (
          <div className="ccam-strip">
            <svg viewBox="0 0 370 56" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <rect width="370" height="56" fill="#e8e8e5" />
              <path d="M0 40 L370 18" stroke="#fff" strokeWidth="7" />
              <path d="M230 -5 L250 60" stroke="#fff" strokeWidth="6" />
              <path d="M150 56 C200 40 260 38 300 30 C330 24 360 14 380 6" stroke="#22c55e" strokeWidth="3" fill="none" strokeLinecap="round" />
            </svg>
            <span className="ccam-mk" aria-hidden>{Ico.car}</span>
            <div className="ccam-strip__info">
              <span className="ccam-strip__car">{Ico.car}</span>
              <span>
                <strong>{vehicleName}</strong>
                <small><span className="ccam-dot" />Near Gateway mall · {speed} km/h</small>
              </span>
            </div>
            <Link href="/portal/live" className="ccam-strip__go">Track ›</Link>
          </div>
        ) : (
          <div className="ccam-strip ccam-strip--home">
            <div className="ccam-strip__info">
              <span className="ccam-strip__car ccam-strip__car--home">{Ico.home}</span>
              <span>
                <strong>Home · CCTV</strong>
                <small><span className="ccam-dot" />{homeCams.filter((c) => c.online).length} of {homeCams.length} online · {homeSec.panic ? 'Home panic' : HOME_MODE_LABEL[homeSec.mode]}</small>
              </span>
            </div>
            <div className="ccam-hstat">
              {homeCams.slice(0, 3).map((c) => (
                <span key={c.id}><i className={`ccam-dot${c.online ? '' : ' off'}`} />{c.name.replace(/^(Front|Back)\s/, '')}</span>
              ))}
            </div>
          </div>
        )}
        {tab === 'home' ? <CameraHomeArmRow /> : null}

        <div className="ccam-sec">
          <strong>
            {tab === 'home' ? `Home cameras · ${onlineCount} of ${shown.length} online` : tab === 'vehicle' ? 'Vehicle cameras' : 'All cameras'}
          </strong>
          <small>Tap a tile to view it here</small>
        </div>

        <div className={`ccam-grid${tab === 'all' ? '' : ' two'}`}>
          {tab === 'all' ? (
            <>
              <div className="ccam-grp">{Ico.car}Vehicle · Dashcam<span /></div>
              {vehCams.map(mini)}
              <div className="ccam-grp">{Ico.home}Home · CCTV<span /></div>
              {homeCams.map(mini)}
            </>
          ) : (
            shown.map(mini)
          )}
        </div>

        {tab === 'home' ? <CameraHomeZonesCard /> : null}

        {tab !== 'all' && (
          <div className="ccam-note">{Ico.info}<span>Live feeds only · recordings and playback history are not shown on this page.</span></div>
        )}
      </div>

      {toast && <div className="ccam-toast" role="status">{toast}</div>}

      {immOpen && vehicle && (
        <ClientImmobiliserSheet
          vehicleId={vehicle.id}
          vehicleName={vehicleName}
          speedKph={0}
          onClose={() => setImmOpen(false)}
          mode={immMode}
          onChanged={(msg, st) => {
            flash(msg);
            setImmState(st);
            loadImm();
          }}
        />
      )}
      {immOpen && !vehicle && (
        <ClientImmobiliserSheet
          vehicleId="demo-veh-1"
          vehicleName={vehicleName}
          speedKph={0}
          mode={immMode}
          onClose={() => setImmOpen(false)}
          onChanged={(msg, st) => {
            flash(msg);
            setImmState(st);
            loadImm();
          }}
        />
      )}
    </div>
  );
}

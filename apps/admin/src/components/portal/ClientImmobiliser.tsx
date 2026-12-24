'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createHoldPress, type HoldPress } from '@/lib/hold-press';
import { CameraStaticFeed } from '@/components/portal/CameraStaticFeed';
import { startControlRoomVoiceCall } from '@/lib/voice-call/signal';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { endPanicEverywhere } from '@/lib/sos-active';
import { LiveStatusTicker } from '@/components/LiveStatusTicker';
import { LiveSyncPill } from '@/components/LiveSyncPill';

export const IMMOBILISE_SPEED_LIMIT = 10;
const HOLD_MS = 1200;

export type ImmobiliserTimelineEntry = { id: string; text: string; at: string; kind: string };
export type ImmobiliserState = {
  vehicleId: string;
  immobilised: boolean;
  immobilisedAt: string | null;
  immobilisedBy: string | null;
  requestedAt: string | null;
  panicAt: string | null;
  doorsLocked: boolean;
  speedLimitKph: number;
  timeline: ImmobiliserTimelineEntry[];
};

export function clockHM(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export async function fetchImmobiliser(vehicleId: string): Promise<ImmobiliserState> {
  const r = await clientApi.get<ApiResponse<ImmobiliserState>>(`/client/vehicles/${vehicleId}/immobiliser`);
  return r.data;
}

async function postImmobiliser(vehicleId: string, action: 'immobilise' | 'release' | 'request', speedKph: number) {
  const r = await clientApi.post<ApiResponse<ImmobiliserState & { message?: string }>>(
    `/client/vehicles/${vehicleId}/immobiliser/${action}`,
    { speedKph },
  );
  return r.data;
}

/** Press-and-hold button with a progress fill. Fires onDone after HOLD_MS. */
function HoldButton({
  className,
  disabled,
  label,
  hint,
  onDone,
  children,
}: {
  className: string;
  disabled?: boolean;
  label: React.ReactNode;
  hint?: string;
  onDone: () => void;
  children?: ReactNode;
}) {
  const [p, setP] = useState(0);
  const raf = useRef(0);
  const start = useRef(0);
  const stop = useCallback(() => {
    activeRef.current = false;
    cancelAnimationFrame(raf.current);
    setP(0);
  }, []);
  useEffect(() => stop, [stop]);
  const activeRef = useRef(false);
  const pressRef = useRef<HoldPress | null>(null);
  const beginRef = useRef<() => void>(() => {});
  const stopRef = useRef<() => void>(() => {});
  if (!pressRef.current) {
    pressRef.current = createHoldPress({
      begin: () => beginRef.current(),
      finish: () => {
        activeRef.current = false;
        stopRef.current();
      },
      isActive: () => activeRef.current,
    });
  }
  const press = pressRef.current;

  const begin = () => {
    if (disabled) return;
    activeRef.current = true;
    start.current = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start.current) / HOLD_MS);
      setP(k);
      if (k >= 1) {
        activeRef.current = false;
        setP(0);
        onDone();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  beginRef.current = begin;
  stopRef.current = stop;
  return (
    <button
      type="button"
      className={`${className}${p > 0 ? ' is-holding' : ''}`}
      disabled={disabled}
      onPointerDown={press.down}
      onPointerUp={press.up}
      onPointerCancel={press.cancel}
      onLostPointerCapture={press.lost}
      onPointerLeave={press.leave}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !disabled) begin();
      }}
      onKeyUp={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="cimm-prog" style={{ transform: `scaleX(${p})` }} aria-hidden />
      {children}
      <span className="cimm-hold__txt">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

const LockIcon = ({ size = 20 }: { size?: number }) => (
  <svg className="ccam-ico" width={size} height={size} viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
);
const StopIcon = ({ size = 21 }: { size?: number }) => (
  <svg className="ccam-ico" width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12" /><path d="M8.5 4.5 7 3M15.5 4.5 17 3" /></svg>
);

/** Confirm / blocked / release sheet. */
export function ClientImmobiliserSheet({
  vehicleId,
  vehicleName,
  speedKph,
  mode = 'immobilise',
  onClose,
  onChanged,
}: {
  vehicleId: string;
  vehicleName: string;
  speedKph: number;
  mode?: 'immobilise' | 'release';
  onClose: () => void;
  onChanged?: (message: string, state: ImmobiliserState) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [requested, setRequested] = useState(false);
  const speed = Math.max(0, Math.round(speedKph));
  const blocked = mode === 'immobilise' && speed >= IMMOBILISE_SPEED_LIMIT;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function run(action: 'immobilise' | 'release' | 'request') {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const st = await postImmobiliser(vehicleId, action, speed);
      if (action === 'request') {
        setRequested(true);
        onChanged?.('Control room asked to immobilise the vehicle', st);
      } else {
        onChanged?.(action === 'immobilise' ? 'Vehicle immobilised · control room notified' : 'Immobiliser released', st);
        onClose();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const release = mode === 'release';
  return (
    <div className="cimm-layer" role="dialog" aria-modal="true" aria-labelledby="cimm-title">
      <button type="button" className="cimm-scrim" aria-label="Close" onClick={onClose} />
      <div className="cimm-modal">
        <div className="cimm-mh">
          <span className="cimm-mi">{release ? <LockIcon size={22} /> : <StopIcon size={22} />}</span>
          <div>
            <h2 id="cimm-title">{release ? 'Release immobiliser?' : 'Immobilise vehicle?'}</h2>
            <small>{release ? `${vehicleName} · the engine can start again` : `${vehicleName} · check the dashcam and speed first`}</small>
          </div>
          <button type="button" className="cimm-x" aria-label="Close" onClick={onClose}>
            <svg className="ccam-ico" width="15" height="15" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>

        {!release && (
          <div className="cimm-mrow">
            <div className="cimm-cam ccam-tile">
              <CameraStaticFeed seed={42} label="Dash forward" />
              <span className="ccam-live"><i />LIVE</span>
              <span className="ccam-demo">DEMO FEED</span>
              <span className="cimm-cn">Dash forward</span>
            </div>
            <div className={`cimm-spd${blocked ? ' is-moving' : ''}`}>
              <small className="k">CURRENT SPEED</small>
              <div className="n"><b>{speed}</b><span>km/h</span></div>
              <span className="lim">{speed < 3 ? 'Stopped' : blocked ? 'Moving' : 'Slow'}</span>
            </div>
          </div>
        )}

        {release ? (
          <div className="cimm-safe">
            <svg className="ccam-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16v.5" /></svg>
            <div><b>Only release when it is safe</b><small>Make sure the vehicle is recovered and the control room agrees.</small></div>
          </div>
        ) : blocked ? (
          <div className="cimm-safe warn">
            <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M12 3 2.5 20h19z" /><path d="M12 9v5M12 17v.5" /></svg>
            <div><b>Vehicle moving, immobiliser unlocks below 10 km/h</b><small>Current speed {speed} km/h · wait until the vehicle slows down.</small></div>
          </div>
        ) : (
          <div className="cimm-safe">
            <svg className="ccam-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>
            <div><b>Safe to immobilise</b><small>Vehicle is {speed < 3 ? 'stopped' : 'moving slowly'} · {speed} km/h is below 10 km/h.</small></div>
          </div>
        )}

        {!release && (
          <div className="cimm-rule">
            <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></svg>
            <span>Safety rule: immobilise is only allowed when the vehicle speed is under 10 km/h.</span>
          </div>
        )}

        <div className="cimm-macts">
          <button type="button" className="cimm-mbtn" onClick={onClose}>Cancel</button>
          {blocked ? (
            <span className="cimm-mbtn dis" aria-disabled="true"><span>Immobilise vehicle</span><small>Disabled while moving</small></span>
          ) : (
            <HoldButton
              className={`cimm-mbtn hold${release ? ' release' : ''}`}
              disabled={busy}
              label={release ? 'Release immobiliser' : 'Immobilise vehicle'}
              hint={busy ? 'Working…' : 'Hold to confirm'}
              onDone={() => void run(release ? 'release' : 'immobilise')}
            />
          )}
        </div>

        {blocked && (
          <button type="button" className="cimm-req" disabled={busy || requested} onClick={() => void run('request')}>
            <svg className="ccam-ico" width="17" height="17" viewBox="0 0 24 24"><path d="M4 13v-1a8 8 0 0 1 16 0v1" /><rect x="3" y="13" width="4" height="6" rx="1.5" /><rect x="17" y="13" width="4" height="6" rx="1.5" /><path d="M19 19a3 3 0 0 1-3 2h-3" /></svg>
            {requested ? 'Request sent to control room' : 'Request control room to immobilise'}
          </button>
        )}
        {err && <div className="cimm-err" role="alert">{err}</div>}
        <div className="cimm-notif">
          <svg className="ccam-ico" viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
          Control room is notified
        </div>
      </div>
    </div>
  );
}

/** Vehicle card shown on the client live map during an active panic. */
export function ClientPanicVehicleCard({
  vehicleId,
  vehicleName,
  speedKph,
  place,
  panicAt,
  onImmobilisedChange,
  onSafe,
}: {
  vehicleId: string;
  vehicleName: string;
  speedKph: number;
  place: string;
  panicAt?: string | null;
  onImmobilisedChange?: (immobilised: boolean) => void;
  /** SEC-17: called after "I'm safe · end panic". */
  onSafe?: () => void;
}) {
  const [state, setState] = useState<ImmobiliserState | null>(null);
  const [sheet, setSheet] = useState<null | 'immobilise' | 'release'>(null);
  const [doorsLocked, setDoorsLocked] = useState(true);
  const [toast, setToast] = useState('');
  const speed = Math.max(0, Math.round(speedKph));

  const load = useCallback(() => {
    fetchImmobiliser(vehicleId)
      .then((s) => {
        setState(s);
        setDoorsLocked(s.doorsLocked);
        onImmobilisedChange?.(s.immobilised);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleId]);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 10000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('immobiliser');
    if (q === 'confirm' || q === 'blocked') setSheet('immobilise');
  }, []);

  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(''), 3000);
  };

  async function lock() {
    try {
      await clientApi.post(`/client/vehicles/${vehicleId}/remote`, { action: doorsLocked ? 'unlock' : 'lock' });
      setDoorsLocked((v) => !v);
      flash(doorsLocked ? 'Doors unlocked' : 'Doors locked');
    } catch {
      flash('Could not change the door locks');
    }
  }
  async function horn() {
    try {
      await clientApi.post(`/client/vehicles/${vehicleId}/remote`, { action: 'horn' });
      flash('Horn / siren sounded');
    } catch {
      flash('Could not sound the horn');
    }
  }

  const imm = Boolean(state?.immobilised);
  const panicTime = clockHM(state?.panicAt ?? panicAt ?? null);

  return (
    <>
      <div className={`cimm-card${imm ? ' is-imm' : ' panic'}`} data-immobilised={imm ? '1' : '0'}>
        <div className="cimm-vh">
          <span className="cimm-ci">
            {imm ? <LockIcon size={22} /> : (
              <svg className="ccam-ico" width="22" height="22" viewBox="0 0 24 24"><path d="M5 16v-4l2-5h10l2 5v4" /><path d="M3 16h18v3H3z" /><circle cx="7" cy="19" r="1.2" /><circle cx="17" cy="19" r="1.2" /></svg>
            )}
          </span>
          <div className="cimm-vt">
            <h2>{vehicleName}</h2>
            <small>
              <span className="ccam-dot off" />
              {imm ? `Engine disabled · ${place}` : `${speed < 3 ? 'Stopped' : `${speed} km/h`} · ${place} · updated ${clockHM(new Date().toISOString())}`}
            </small>
          </div>
          <LiveSyncPill className="cimm-live-sync" />
        <span className={`cimm-st ${imm ? 'imm' : 'panic'}`}>{imm ? 'IMMOBILISED' : 'PANIC'}</span>
        </div>
        <LiveStatusTicker
          className="cimm-live-ticker"
          items={['Autonomous telemetry active', imm ? 'Engine disabled · vehicle immobilised' : `Speed ${speed < 3 ? 0 : speed} km/h`, imm || doorsLocked ? 'Doors locked' : 'Doors unlocked', 'Vehicle GPS synced', 'Control room link encrypted', 'Signal strong']}
        />
        <div className="cimm-stats">
          <div><small>SPEED</small><b>{imm ? 0 : speed} km/h</b></div>
          {imm ? <div><small>ENGINE</small><b className="red">Disabled</b></div> : <div><small>IGNITION</small><b>On</b></div>}
          <div><small>DOORS</small><b>{imm || doorsLocked ? 'Locked' : 'Unlocked'}</b></div>
        </div>

        {imm ? (
          <HoldButton className="cimm-release" label="Release" hint="Hold, then confirm" onDone={() => setSheet('release')}>
            <svg className="ccam-ico" width="20" height="20" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></svg>
          </HoldButton>
        ) : (
          <HoldButton className="cimm-immob" label="Immobilise" hint="Hold, then confirm" onDone={() => setSheet('immobilise')}>
            <StopIcon />
          </HoldButton>
        )}

        {imm ? (
          <div className="cimm-tl">
            <div className="cimm-tld"><i /><s /></div>
            <div>
              <p>Immobilised {clockHM(state?.immobilisedAt)} by {state?.immobilisedBy ?? 'you'} · control room notified</p>
              <small>Engine will stay disabled until released.</small>
              <div className="cimm-prev"><i />PANIC sent {panicTime} · Armed response dispatched</div>
              {(state?.timeline ?? [])
                .filter((t) => t.kind === 'request' || t.kind === 'release')
                .slice(-2)
                .map((t) => (
                  <div key={t.id} className="cimm-prev"><i />{t.text} {clockHM(t.at)}</div>
                ))}
            </div>
          </div>
        ) : (
          <div className="cimm-acts4">
            <button type="button" onClick={() => void lock()}><LockIcon size={19} />{doorsLocked ? 'Unlock' : 'Lock'}</button>
            <button type="button" onClick={() => void horn()}>
              <svg className="ccam-ico" width="19" height="19" viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6l-5 4z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></svg>
              Horn / Siren
            </button>
            <Link href="/portal/cameras?view=vehicle">
              <svg className="ccam-ico" width="19" height="19" viewBox="0 0 24 24"><path d="M3 7h12v10H3z" /><path d="m15 11 6-3v8l-6-3" /></svg>
              Live cam
            </Link>
            <button type="button" className="call" onClick={() => startControlRoomVoiceCall()}>
              <svg className="ccam-ico" width="19" height="19" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>
              <span>Call<br />control room</span>
            </button>
          </div>
        )}
        <PanicSafeButton onEnded={onSafe} />
        {state?.requestedAt && !imm && <div className="cimm-reqnote">Immobilise requested from control room · {clockHM(state.requestedAt)}</div>}
        {toast && <div className="cimm-toast" role="status">{toast}</div>}
      </div>

      {sheet && (
        <ClientImmobiliserSheet
          vehicleId={vehicleId}
          vehicleName={vehicleName}
          speedKph={sheet === 'release' ? 0 : speed}
          mode={sheet}
          onClose={() => setSheet(null)}
          onChanged={(m, st) => {
            flash(m);
            setState(st);
            onImmobilisedChange?.(st.immobilised);
          }}
        />
      )}
    </>
  );
}

/** SEC-17: end the active panic from the live-map vehicle card. Same action as the SOS fan's "I'm safe". */
function PanicSafeButton({ onEnded }: { onEnded?: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const end = async () => {
    setBusy(true);
    await endPanicEverywhere((path, body) => clientApi.post(path, body));
    setBusy(false);
    setConfirm(false);
    onEnded?.();
  };
  if (confirm) {
    return (
      <div className="cimm-safe-end is-confirm" role="group" aria-label="Confirm end panic" data-panic-safe-confirm>
        <button type="button" className="cimm-safe-end__yes" disabled={busy} onClick={() => void end()}>
          {busy ? 'Ending…' : 'Confirm · I\'m safe, end panic'}
        </button>
        <button type="button" className="cimm-safe-end__no" disabled={busy} onClick={() => setConfirm(false)}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="cimm-safe-end"
      data-panic-safe
      onClick={() => {
        setConfirm(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setConfirm(false), 6000);
      }}
    >
      <span aria-hidden>✓</span> I&apos;m safe · end panic
    </button>
  );
}

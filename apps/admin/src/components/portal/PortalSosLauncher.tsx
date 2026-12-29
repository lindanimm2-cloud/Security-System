'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as RKeyboardEvent,
  type MouseEvent as RMouseEvent,
  type PointerEvent as RPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { createHoldPress, type HoldPress } from '@/lib/hold-press';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { CONTROL_ROOM_LINE } from '@/lib/control-room-line';
import { startControlRoomVoiceCall } from '@/lib/voice-call/signal';
import {
  FirePanicIcon,
  MedicalPanicIcon,
  PanicAlertIcon,
  SilentPanicIcon,
  VehiclePanicIcon,
} from '@/components/portal/PanicNeuIcons';
import { usePortalSosTarget } from '@/components/portal/PortalSosContext';
import { endPanicEverywhere, onPanicEndedReset, setActivePanic, setPanicFanOpen, togglePanicFan, updateActivePanic, useActivePanic } from '@/lib/sos-active';
import { playSosAlert, sendBrowserNotification, unlockAlertAudio } from '@/lib/alert-feedback';
import { recordClientPanic, startLivePhoneTracking } from '@/lib/live-panic-store';

/**
 * Client SOS — one raised round SOS button (phone tab bar centre, desktop
 * live-map bottom-centre, or the Home quick action).
 *
 * Tap SOS → five emergency types fan out around the SOS button itself
 * (Panic · Fire · Medical · Vehicle · Home) plus a small More and Close.
 * Press and HOLD a type: a ring fills around it (the SOS button mirrors its
 * colour) → release early cancels → full hold dispatches straight away →
 * Sending… → Received by control room. More opens a glass sheet with the
 * secondary actions (Silent, Track me, Escort, Roadside, Test — each hold to
 * send — and Call control room, a tap).
 *
 * All dispatch goes through the existing client endpoints (panic / silent /
 * medical / fire / vehicle remote panic / service requests) after sharing
 * the phone's location.
 */

export type SosKind =
  | 'panic'
  | 'silent'
  | 'medical'
  | 'fire'
  | 'breakin'
  | 'roadside'
  | 'track'
  | 'test'
  | 'vehicle'
  | 'escort';

type Tone = 'danger' | 'muted' | 'fire' | 'medical' | 'home' | 'vehicle' | 'warn' | 'track' | 'test';

type SosDef = {
  kind: SosKind;
  label: string;
  /** Short line for the More sheet / status. */
  hint: string;
  holdMs: number;
  tone: Tone;
  icon: ReactNode;
};

type Phase =
  | { step: 'menu' }
  | { step: 'sending'; def: SosDef }
  | { step: 'sent'; def: SosDef; at: Date; located: boolean; error?: string; ref?: string; incidentId?: string | null };

const ICON_CLS = 'portal-sos__svg';

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg className={ICON_CLS} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
const RoadsideIcon = () => (
  <Svg>
    <path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.6-.5-.5-2.6z" />
  </Svg>
);
const EscortIcon = () => (
  <Svg>
    <path d="M12 3l7 3v5c0 4.4-3 8.3-7 9.5C8 19.3 5 15.4 5 11V6z" />
    <path d="M9 12l2 2 4-4" />
  </Svg>
);
const HomeIcon = () => (
  <Svg>
    <path d="M4 11 12 4.5l8 6.5" />
    <path d="M6 9.5V20h12V9.5" />
    <path d="M12 12v3.2M12 17.6h.01" />
  </Svg>
);
const TrackIcon = () => (
  <Svg>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </Svg>
);
const TestIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.3 12.3 2.5 2.5 4.9-5.1" />
  </Svg>
);
const MoreIcon = () => (
  <Svg>
    <circle cx="6" cy="12" r="1.3" fill="currentColor" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    <circle cx="18" cy="12" r="1.3" fill="currentColor" />
  </Svg>
);
const CloseIcon = () => (
  <Svg>
    <path d="M7 7l10 10M17 7L7 17" />
  </Svg>
);
const PhoneIcon = () => (
  <Svg>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
  </Svg>
);

const CheckIcon = () => (
  <Svg>
    <path d="m6 12.5 4 4 8-9" />
  </Svg>
);

const DEF = {
  panic: { kind: 'panic', label: 'Panic', hint: 'Immediate armed response', holdMs: 1200, tone: 'danger', icon: <PanicAlertIcon className={ICON_CLS} /> },
  fire: { kind: 'fire', label: 'Fire', hint: 'Fire unit + dispatch', holdMs: 1200, tone: 'fire', icon: <FirePanicIcon className={ICON_CLS} /> },
  medical: { kind: 'medical', label: 'Medical', hint: 'Ambulance + medical profile', holdMs: 1200, tone: 'medical', icon: <MedicalPanicIcon className={ICON_CLS} /> },
  vehicle: { kind: 'vehicle', label: 'Vehicle', hint: 'Vehicle emergency · dash cameras open for control', holdMs: 1200, tone: 'vehicle', icon: <VehiclePanicIcon className={ICON_CLS} /> },
  breakin: { kind: 'breakin', label: 'Home', hint: 'Break-in / home security · armed response', holdMs: 1200, tone: 'home', icon: <HomeIcon /> },
  silent: { kind: 'silent', label: 'Silent emergency', hint: 'Discreet · nothing shows or sounds on this phone', holdMs: 1800, tone: 'muted', icon: <SilentPanicIcon className={ICON_CLS} /> },
  track: { kind: 'track', label: 'Track me', hint: 'Share live location with control', holdMs: 900, tone: 'track', icon: <TrackIcon /> },
  escort: { kind: 'escort', label: 'Escort me', hint: 'Armed escort to a destination', holdMs: 900, tone: 'warn', icon: <EscortIcon /> },
  roadside: { kind: 'roadside', label: 'Roadside assist', hint: 'Breakdown · tyre, battery, tow', holdMs: 900, tone: 'vehicle', icon: <RoadsideIcon /> },
  test: { kind: 'test', label: 'Test alert', hint: 'Checks the link · nobody is dispatched', holdMs: 800, tone: 'test', icon: <TestIcon /> },
} satisfies Record<SosKind, SosDef>;

/** Vehicle on the ring = vehicle panic when a vehicle is selected, else roadside (breakdown). */
function ringDefs(hasVehicle: boolean): SosDef[] {
  const vehicle: SosDef = hasVehicle ? DEF.vehicle : { ...DEF.roadside, label: 'Vehicle', hint: 'Breakdown or accident · roadside response' };
  return [DEF.panic, DEF.fire, DEF.medical, vehicle, DEF.breakin];
}
/** Left → right around the top of the SOS button. Order: Medical, Fire, Panic (top), Vehicle, Home. */
const RING_ORDER: SosKind[] = ['medical', 'fire', 'panic', 'vehicle', 'breakin'];
const RING_ANGLES = [155, 122.5, 90, 57.5, 25];

const SENT_COPY: Record<SosKind, { title: string; detail: string }> = {
  panic: { title: 'Received by control room', detail: 'Armed response is being dispatched.' },
  silent: { title: 'Received', detail: 'Control room notified quietly.' },
  medical: { title: 'Received by control room', detail: 'Ambulance requested · medical profile shared.' },
  fire: { title: 'Received by control room', detail: 'Fire unit and dispatch notified.' },
  breakin: { title: 'Received by control room', detail: 'Armed response to your home.' },
  roadside: { title: 'Received by control room', detail: 'A controller will call to confirm roadside help.' },
  track: { title: 'Tracking you live', detail: 'Control room can follow your location.' },
  test: { title: 'Test received', detail: 'TEST only · nobody was dispatched.' },
  vehicle: { title: 'Received by control room', detail: 'Control room is viewing your dash cameras.' },
  escort: { title: 'Received by control room', detail: 'A controller will call to confirm the route.' },
};

async function getFix(fallback?: { lat: number; lng: number } | null): Promise<{ lat: number; lng: number; live: boolean } | null> {
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const live = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 3500, maximumAge: 15000 },
      );
    });
    if (live) return { ...live, live: true };
  }
  return fallback ? { ...fallback, live: false } : null;
}

function idOf(res: unknown): string | null {
  const d = (res as { data?: Record<string, unknown> } | null)?.data;
  const v = d?.incidentId ?? d?.id;
  return typeof v === 'string' ? v : null;
}

function refOf(res: unknown): string | undefined {
  const d = (res as { data?: Record<string, unknown> } | null)?.data;
  // Only show human-friendly references (e.g. NX-S021), never raw ids.
  const v = d?.publicRef;
  return typeof v === 'string' && v.length <= 14 ? v : undefined;
}

type Anchor = { x: number; y: number; size: number };

/** Centre of the visible SOS button (tab bar / map); fallback bottom-centre. */
function findAnchor(own: HTMLElement | null): Anchor {
  const candidates: (HTMLElement | null)[] = [
    own && !own.classList.contains('portal-sos-inline') ? own : null,
    ...Array.from(document.querySelectorAll<HTMLElement>('.sos-orb--dock, .sos-orb--map')),
  ];
  for (const el of candidates) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none') {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
    }
  }
  return { x: window.innerWidth / 2, y: window.innerHeight - 96, size: 72 };
}

export function PortalSosLauncher(props: {
  /** Called after an alert is accepted (e.g. refresh map status). */
  onSent?: (kind: SosKind) => void;
  /** dock = centre of the phone tab bar · map = bottom-centre of a map · inline = quick-action row. */
  variant?: 'dock' | 'map' | 'inline' | 'fab';
  vehicleId?: string | null;
  location?: { lat: number; lng: number } | null;
  address?: string | null;
  /** Use the target registered by the current page (live map) when props are absent. */
  useRegistered?: boolean;
}) {
  const registered = usePortalSosTarget();
  const reg = props.useRegistered ? registered : null;
  const vehicleId = props.vehicleId ?? reg?.vehicleId ?? null;
  const location = props.location ?? reg?.location ?? null;
  const address = props.address ?? reg?.address ?? null;
  const onSentProp = props.onSent;
  const onSentReg = reg?.onSent;
  const variant = props.variant === 'fab' ? 'map' : props.variant ?? 'map';

  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ step: 'menu' });
  /** Type currently being held (drives the SOS mirror + note). */
  const [holding, setHolding] = useState<{ def: SosDef; p: number } | null>(null);
  const [tapHint, setTapHint] = useState(false);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sheet, setSheet] = useState(false);
  const [discreet, setDiscreet] = useState<Date | null>(null);
  /** SOS button hold (hold the SOS itself to raise a generic Panic straight away). */
  const [orbP, setOrbP] = useState(0);
  const [orbHint, setOrbHint] = useState(false);
  const orbHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [classify, setClassify] = useState<{ picked: string | null; busy: string | null; error: string | null }>({ picked: null, busy: null, error: null });
  /** SEC-15: bumps each time a type is picked, so the fan auto-closes only after a fresh pick (not when reopened). */
  const [pickSeq, setPickSeq] = useState(0);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [mounted, setMounted] = useState(false);
  const orbRef = useRef<HTMLButtonElement | null>(null);
  const coreRef = useRef<HTMLButtonElement | null>(null);

  const ring = ringDefs(Boolean(vehicleId));
  const ringByKind = new Map<SosKind, SosDef>(ring.map((d) => [d.kind === 'roadside' ? 'vehicle' : d.kind, d]));
  const moreDefs: SosDef[] = [DEF.silent, DEF.track, DEF.escort, DEF.roadside, DEF.test];

  useEffect(() => setMounted(true), []);

  const active = useActivePanic();
  const [hostOk, setHostOk] = useState(false);
  // SEC-15: the visible SOS launcher (dock on phones, map button on desktop) keeps showing the
  // RECEIVED toggle while the panic is active, even after navigation.
  useEffect(() => {
    if (!active) return;
    const check = () => {
      const vis = (el: Element | null) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none';
      };
      const docks = Array.from(document.querySelectorAll('.sos-orb--dock'));
      const maps = Array.from(document.querySelectorAll('.sos-orb--map'));
      if (variant === 'dock') setHostOk(vis(orbRef.current) || !maps.some(vis));
      else if (variant === 'map') setHostOk(!docks.some(vis) && vis(orbRef.current));
      else setHostOk(!docks.some(vis) && !maps.some(vis));
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [active, variant]);
  const persist = Boolean(active) && hostOk;

  useLayoutEffect(() => {
    if (!open && !persist) return;
    const place = () => setAnchor(findAnchor(orbRef.current));
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, persist]);

  const close = useCallback(() => {
    setOpen(false);
    setSheet(false);
    setHolding(null);
    setTapHint(false);
    setPhase({ step: 'menu' });
    requestAnimationFrame(() => orbRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || phase.step === 'sending') return;
      if (sheet) setSheet(false);
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, phase.step, sheet, close]);
  useEffect(() => () => { if (tapTimer.current) clearTimeout(tapTimer.current); }, []);

  useEffect(() => {
    if (open && phase.step === 'menu' && !sheet) {
      const id = requestAnimationFrame(() => coreRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [open, phase.step, sheet]);

  const send = useCallback(
    async (def: SosDef) => {
      if (def.kind === 'silent') {
        // Discreet: collapse immediately — nothing on screen says "panic".
        setOpen(false);
        setSheet(false);
        setHolding(null);
        setPhase({ step: 'menu' });
      } else {
        setSheet(false);
        setHolding(null);
        setPhase({ step: 'sending', def });
      }
      const fix = await getFix(location);
      if (fix && def.kind !== 'test') {
        try {
          await clientApi.post('/client/tracking', { lat: fix.lat, lng: fix.lng });
        } catch {
          /* location share is best-effort; the alert must still go out */
        }
      }
      const where = address || (fix ? `${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}` : 'Client location');
      const geo = fix ? { lat: fix.lat, lng: fix.lng } : {};
      let error: string | undefined;
      let res: unknown = null;
      try {
        switch (def.kind) {
          case 'panic':
            res = await clientApi.post('/client/panic', { silent: false });
            break;
          case 'silent':
            res = await clientApi.post('/client/panic', { silent: true });
            break;
          case 'breakin':
            res = await clientApi.post('/client/panic', { silent: false, category: 'BREAK_IN', details: { location: where, ...geo } });
            break;
          case 'medical':
            res = await clientApi.post('/client/medical/emergency');
            break;
          case 'fire':
            res = await clientApi.post('/client/fire/emergency');
            break;
          case 'vehicle':
            if (vehicleId) res = await clientApi.post<ApiResponse<unknown>>(`/client/vehicles/${vehicleId}/remote`, { action: 'panic' });
            break;
          case 'track':
            res = await clientApi.post('/client/service-requests', {
              kind: 'share-location',
              details: { location: where, ...geo, source: 'SOS · Track me' },
            });
            break;
          case 'test':
            res = await clientApi.post('/client/panic/test', { test: true, details: { location: where, source: 'SOS · Test alert' } });
            break;
          case 'roadside':
          case 'escort':
            res = await clientApi.post('/client/service-requests', {
              kind: def.kind,
              details: { location: where, ...geo, source: 'SOS' },
            });
            break;
        }
      } catch (err) {
        error = err instanceof Error ? err.message : 'Could not reach the control room';
      }
      if (!error) {
        onSentProp?.(def.kind);
        onSentReg?.(def.kind);
      }
      if (def.kind === 'panic') setClassify({ picked: null, busy: null, error: null });
      if (def.kind === 'panic' && !error) {
        setActivePanic({ incidentId: idOf(res), ref: refOf(res) ?? null, picked: null, pickedLabel: null, fanOpen: true });
        unlockAlertAudio();
        playSosAlert(false);
        const incId = idOf(res) ?? `demo-inc-${Date.now()}`;
        recordClientPanic({
          incidentId: incId,
          emergencyType: 'SOS Panic',
          source: 'sos',
          address: where || '12 Jacaranda Close, Sunnyvale Estate',
          phoneLat: geo.lat,
          phoneLng: geo.lng,
        });
        startLivePhoneTracking(incId, (lat, lng, address) => {
          void clientApi.post('/client/panic/location', { incidentId: incId, lat, lng, address }).catch(() => undefined);
        });
        sendBrowserNotification('SOS Panic Sent', 'Control room alerted. Live phone GPS tracking active.', { tone: 'panic', forceBanner: true });
      }
      if (def.kind === 'silent' && !error) {
        setDiscreet(new Date());
        return;
      }
      if (def.kind === 'silent') setOpen(true);
      setPhase({ step: 'sent', def, at: new Date(), located: Boolean(fix), error, ref: refOf(res), incidentId: idOf(res) });
    },
    [address, location, onSentProp, onSentReg, vehicleId],
  );

  const cancelAlert = async () => {
    setDiscreet(null);
    close();
    onSentProp?.('panic');
    onSentReg?.('panic');
    await endPanicEverywhere((path, body) => clientApi.post(path, body));
  };

  // SEC-19: panic ended elsewhere (e.g. the live-map vehicle card) — close this launcher's
  // sent/received overlay so the old "Received by control room" card can't reappear.
  const endResetRef = useRef<() => void>(() => {});
  endResetRef.current = () => {
    setDiscreet(null);
    setSheet(false);
    setHolding(null);
    setOpen(false);
    setPhase({ step: 'menu' });
    setClassify({ picked: null, busy: null, error: null });
  };
  useEffect(() => onPanicEndedReset(() => endResetRef.current()), []);

  const classifyPanic = async (incidentId: string | null | undefined, t: (typeof PANIC_TYPES)[number]) => {
    setClassify((c) => ({ ...c, busy: t.key, error: null }));
    try {
      await clientApi.post('/client/panic/classify', { incidentId: incidentId ?? null, type: t.key });
      setClassify({ picked: t.key, busy: null, error: null });
      updateActivePanic({ picked: t.key, pickedLabel: PANIC_TYPE_SHORT[t.key] });
      setPickSeq((n) => n + 1);
    } catch (err) {
      setClassify((c) => ({ ...c, busy: null, error: err instanceof Error ? err.message : 'Could not update the alert' }));
    }
  };

  // SOS button: press and hold to send a generic Panic immediately; a quick tap shows the hold hint.
  const orbHold = useRef<{ active: boolean; done: boolean; start: number; raf: number | null }>({ active: false, done: false, start: 0, raf: null });
  const orbBegin = () => {
    const h = orbHold.current;
    if (h.active || open) return;
    h.active = true;
    h.done = false;
    h.start = performance.now();
    const tick = (t: number) => {
      if (!h.active) return;
      const v = Math.min(1, (t - h.start) / DEF.panic.holdMs);
      setOrbP(v);
      if (v >= 1) {
        h.active = false;
        h.done = true;
        h.raf = null;
        setOrbP(0);
        buzz(60);
        setOpen(true);
        setSheet(false);
        void send(DEF.panic);
        return;
      }
      h.raf = requestAnimationFrame(tick);
    };
    h.raf = requestAnimationFrame(tick);
  };
  const orbEnd = (cancelled: boolean) => {
    const h = orbHold.current;
    if (h.done) {
      h.done = false;
      return;
    }
    if (!h.active) return;
    h.active = false;
    if (h.raf) cancelAnimationFrame(h.raf);
    h.raf = null;
    setOrbP(0);
    if (!cancelled) {
      setOrbHint(true);
      if (orbHintTimer.current) clearTimeout(orbHintTimer.current);
      orbHintTimer.current = setTimeout(() => setOrbHint(false), 2000);
    }
  };
  const orbBeginRef = useRef(orbBegin);
  const orbEndRef = useRef(orbEnd);
  orbBeginRef.current = orbBegin;
  orbEndRef.current = orbEnd;
  const orbOpenRef = useRef(open);
  orbOpenRef.current = open;
  const orbPressRef = useRef<HoldPress | null>(null);
  if (!orbPressRef.current) {
    orbPressRef.current = createHoldPress({
      begin: () => {
        if (orbOpenRef.current) return;
        orbBeginRef.current();
      },
      finish: (c) => {
        if (orbOpenRef.current && !orbHold.current.active && !orbHold.current.done) {
          close();
          return;
        }
        orbEndRef.current(c);
      },
      isActive: () => orbHold.current.active,
    });
  }
  const orbPress = orbPressRef.current;
  useEffect(() => () => { if (orbHintTimer.current) clearTimeout(orbHintTimer.current); }, []);

  const toggle = () => (open ? close() : setOpen(true));
  const orbHoldProps = {
    onPointerDown: orbPress.down,
    onPointerUp: orbPress.up,
    onPointerCancel: orbPress.cancel,
    onLostPointerCapture: orbPress.lost,
    onPointerLeave: orbPress.leave,
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
    onKeyDown: (e: RKeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
        e.preventDefault();
        if (open) close();
        else {
          setOpen(true);
          setSheet(false);
          void send(DEF.panic);
        }
      }
    },
  };

  const orbFace = (
    <span className="sos-orb__face">
      <span className="sos-orb__ring" aria-hidden />
      <span className="sos-orb__label">SOS</span>
    </span>
  );

  const trigger =
    variant === 'inline' ? (
      <button
        data-tour="sos"
        ref={orbRef}
        type="button"
        className={`portal-sos-inline${open ? ' is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Emergency SOS. Opens emergency types."
        {...orbHoldProps}
      >
        <span className="sos-orb sos-orb--sm" aria-hidden>
          {orbFace}
        </span>
        <span className="portal-sos-inline__text">
          <strong>Emergency SOS</strong>
          <small>Panic · Fire · Medical · Vehicle · Home</small>
        </span>
        {discreet ? <span className="sos-orb__dot" title="Silent alert active" /> : null}
      </button>
    ) : (
      <button
        data-tour="sos"
        ref={orbRef}
        type="button"
        className={`sos-orb sos-orb--${variant}${open ? ' is-open' : ''}${orbP > 0 ? ' is-holding' : ''}`}
        style={{ ['--sos-orb-p' as string]: `${orbP * 360}deg` } as CSSProperties}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Emergency SOS. Opens emergency types."
        {...orbHoldProps}
      >
        <span className="sos-orb__pulse" aria-hidden />
        {orbFace}
        {discreet ? <span className="sos-orb__dot" title="Silent alert active" /> : null}
      </button>
    );

  const hold = {
    onProgress: (def: SosDef, p: number) => {
      setTapHint(false);
      setHolding(p > 0 ? { def, p } : null);
    },
    onTap: () => {
      setHolding(null);
      setTapHint(true);
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = setTimeout(() => setTapHint(false), 1800);
    },
    onDone: (def: SosDef) => {
      setHolding(null);
      void send(def);
    },
  };

  // SEC-15: after a type is picked (toast "Control room updated: …"), close the fan ~1.5 s later.
  // The alert stays active; the RECEIVED button stays as the toggle to bring the fan back.
  useEffect(() => {
    if (!pickSeq) return;
    const id = window.setTimeout(() => setPanicFanOpen(false), 1500);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickSeq]);

  const busy = phase.step === 'sending';
  const status = phase.step !== 'menu';
  // Received generic panic: round type buttons fan out around SOS instead of the square status card.
  const localFan = phase.step === 'sent' && !phase.error && phase.def.kind === 'panic';
  const localBusy = open && (phase.step === 'sending' || phase.step === 'menu' || (phase.step === 'sent' && !localFan));
  // Another launcher (e.g. the hidden desktop map button) sent the panic and still shows it: the host takes over.
  const handedOff = open && localFan && Boolean(active) && !persist && mounted &&
    Array.from(document.querySelectorAll('.sos-orb--dock, .sos-orb--map')).some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none'; });
  const persistFan = persist && !localBusy;
  const panicFan = persistFan || (open && localFan && Boolean(active));
  const fanExpanded = panicFan && Boolean(active?.fanOpen);
  const closeRef = useRef(close);
  closeRef.current = close;

  // SEC-15: while the received-panic fan is open, taps pass through to the page (vehicle card, dock).
  // A tap outside the fan's own buttons closes the fan; the alert stays active.
  useEffect(() => {
    if (!fanExpanded) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || typeof t.closest !== 'function') return;
      if (t.closest('.sos-fan__opt, .sos-fan__chip, .sos-radial__core, .sos-active-pill, .vcall')) return;
      setPanicFanOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [fanExpanded]);

  const coreDef = phase.step === 'menu' ? holding?.def ?? null : phase.def;
  const coreP = phase.step === 'menu' ? holding?.p ?? 0 : 0;
  const isHeld = (d: SosDef) => holding?.def.kind === d.kind && holding.def.label === d.label;

  const overlay =
    (open || persistFan) && !handedOff && anchor ? (
      <div
        className={`sos-radial${status ? ' is-status' : ''}${holding && !status ? ' has-pick' : ''}${panicFan ? ' is-passthrough' : ''}${panicFan && !fanExpanded ? ' is-collapsed' : ''}`}
        role="dialog"
        aria-modal={panicFan ? undefined : true}
        aria-label="Emergency SOS"
        style={{ ['--ax' as string]: `${anchor.x}px`, ['--ay' as string]: `${anchor.y}px`, ['--os' as string]: `${anchor.size}px` } as CSSProperties}
      >
        {panicFan ? null : <button type="button" className="sos-radial__scrim" aria-label="Close emergency menu" tabIndex={-1} onClick={() => !busy && close()} />}

        <div className="sos-radial__anchor">
          {phase.step === 'menu' && !persistFan ? (
            <>
              <div
                className={`sos-radial__hint${holding && !sheet ? ` sos-tone--${holding.def.tone} is-armed` : ''}${tapHint ? ' is-tip' : ''}`}
                aria-live="polite"
              >
                {holding && !sheet ? (
                  <>
                    <i aria-hidden />
                    Keep holding to send <b>{holding.def.label}</b>
                  </>
                ) : tapHint ? (
                  <b>Press and hold to send</b>
                ) : discreet ? (
                  <>
                    Silent alert active ·{' '}
                    <button type="button" onClick={() => void cancelAlert()}>
                      Cancel it
                    </button>
                  </>
                ) : (
                  'Press and hold an emergency'
                )}
              </div>
              {RING_ORDER.map((k, i) => {
                const d = ringByKind.get(k)!;
                const a = (RING_ANGLES[i] * Math.PI) / 180;
                return (
                  <HoldControl
                    key={k}
                    def={d}
                    className={`sos-radial__opt sos-tone--${d.tone}${isHeld(d) ? ' is-on' : ''}`}
                    style={{ ['--fx' as string]: Math.cos(a).toFixed(4), ['--fy' as string]: (-Math.sin(a)).toFixed(4), ['--i' as string]: i } as CSSProperties}
                    {...hold}
                  >
                    <span className="sos-radial__btn" aria-hidden>
                      <span className="sos-radial__prog" />
                      {d.icon}
                    </span>
                    <span className="sos-radial__label">{d.label}</span>
                  </HoldControl>
                );
              })}
              <button
                type="button"
                className="sos-radial__chip sos-radial__chip--more"
                aria-label="More emergency options"
                aria-haspopup="dialog"
                onClick={() => setSheet(true)}
              >
                <span className="sos-radial__chip-btn" aria-hidden>
                  <MoreIcon />
                </span>
                <span className="sos-radial__label">More</span>
              </button>
              <button type="button" className="sos-radial__chip sos-radial__chip--close" aria-label="Close emergency menu" onClick={close}>
                <span className="sos-radial__chip-btn" aria-hidden>
                  <CloseIcon />
                </span>
              </button>
            </>
          ) : null}

          {fanExpanded ? (
            <>
              <div className="sos-radial__hint sos-fan__hint" aria-live="polite" data-panic-fan-hint>
                {classify.error ? (
                  <b>{classify.error}</b>
                ) : classify.picked ? (
                  <>
                    <i aria-hidden />
                    Control room updated: <b>{PANIC_TYPES.find((t) => t.key === classify.picked)?.label}</b>
                  </>
                ) : (
                  <>
                    <i aria-hidden />
                    <b>Received by control room</b> · tap what is happening
                  </>
                )}
              </div>
              {PANIC_TYPES.map((t, i) => {
                const a = (RING_ANGLES[i] * Math.PI) / 180;
                const on = classify.picked === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    className={`sos-radial__opt sos-fan__opt sos-tone--${PANIC_TYPE_TONE[t.key]}${on ? ' is-picked' : ''}`}
                    style={{ ['--fx' as string]: Math.cos(a).toFixed(4), ['--fy' as string]: (-Math.sin(a)).toFixed(4), ['--i' as string]: i } as CSSProperties}
                    aria-pressed={on}
                    disabled={Boolean(classify.busy)}
                    data-panic-type={t.key}
                    onClick={() => void classifyPanic(active?.incidentId ?? (phase.step === 'sent' ? phase.incidentId : null), t)}
                  >
                    <span className="sos-radial__btn" aria-hidden>
                      {classify.busy === t.key ? '…' : on ? '✓' : PANIC_TYPE_ICON[t.key]}
                    </span>
                    <span className="sos-radial__label">{PANIC_TYPE_SHORT[t.key]}</span>
                  </button>
                );
              })}
              <button
                type="button"
                className="sos-radial__chip sos-radial__chip--more sos-fan__chip"
                aria-label="Call control room"
                data-fan-call
                onClick={() => startControlRoomVoiceCall({ incidentId: active?.incidentId ?? (phase.step === 'sent' ? phase.incidentId ?? null : null), incidentRef: active?.ref ?? (phase.step === 'sent' ? phase.ref ?? null : null) })}
              >
                <span className="sos-radial__chip-btn" aria-hidden>
                  <PhoneIcon />
                </span>
                <span className="sos-radial__label">Call</span>
              </button>
              <button type="button" className="sos-radial__chip sos-radial__chip--close sos-fan__chip sos-fan__chip--safe" aria-label="I'm safe, cancel alert" data-fan-safe onClick={() => void cancelAlert()}>
                <span className="sos-radial__chip-btn" aria-hidden>
                  ✓
                </span>
                <span className="sos-radial__label">I&apos;m safe</span>
              </button>
            </>
          ) : status && !persistFan ? (
            <div className={`sos-radial__card sos-tone--${phase.def.tone}${phase.step === 'sent' && phase.error ? ' is-error' : ''}`} aria-live="assertive">
              {phase.step === 'sending' ? (
                <>
                  <span className="sos-radial__card-kicker">{phase.def.kind === 'test' ? 'Test alert' : phase.def.label}</span>
                  <strong>{phase.def.kind === 'test' ? 'Sending test…' : 'Sending…'}</strong>
                  <small>{phase.def.kind === 'test' ? 'TEST only · nobody is dispatched' : 'Sharing your location with the control room'}</small>
                </>
              ) : (
                <>
                  <span className="sos-radial__card-kicker">
                    {phase.def.kind === 'test' && !phase.error ? <em className="sos-radial__test">TEST</em> : null}
                    {phase.def.kind === 'test' ? 'Test alert' : phase.def.label}
                  </span>
                  <strong>{phase.error ? 'Not sent — call us now' : SENT_COPY[phase.def.kind].title}</strong>
                  <small>
                    {phase.error ??
                      `${SENT_COPY[phase.def.kind].detail} ${phase.at.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}${phase.ref ? ` · Ref ${phase.ref}` : ''}${phase.def.kind !== 'test' && !phase.located ? ' · last known location' : ''}`}
                  </small>
                  {phase.step === 'sent' && !phase.error && phase.def.kind === 'panic' ? (
                    <div className="sos-classify" role="group" aria-label="What is happening? Optional">
                      <span className="sos-classify__q">
                        {classify.picked
                          ? `Control room updated: ${PANIC_TYPES.find((t) => t.key === classify.picked)?.label}`
                          : 'What is happening? (optional, help is already on the way)'}
                      </span>
                      <div className="sos-classify__opts">
                        {PANIC_TYPES.map((t) => (
                          <button
                            key={t.key}
                            type="button"
                            className={`sos-classify__opt${classify.picked === t.key ? ' is-on' : ''}`}
                            aria-pressed={classify.picked === t.key}
                            disabled={Boolean(classify.busy)}
                            data-panic-type={t.key}
                            onClick={() => void classifyPanic(phase.incidentId, t)}
                          >
                            {classify.busy === t.key ? 'Updating…' : t.label}
                          </button>
                        ))}
                      </div>
                      {classify.error ? <small className="sos-classify__err">{classify.error}</small> : null}
                    </div>
                  ) : null}
                  <div className="sos-radial__card-row">
                    <button
                      type="button"
                      className="sos-radial__act"
                      onClick={() => startControlRoomVoiceCall({ incidentId: phase.incidentId ?? null, incidentRef: phase.ref ?? null })}
                    >
                      <PhoneIcon /> Call
                    </button>
                    {!phase.error && (phase.def.kind === 'panic' || phase.def.kind === 'vehicle' || phase.def.kind === 'breakin') ? (
                      <button type="button" className="sos-radial__act sos-radial__act--safe" onClick={() => void cancelAlert()}>
                        I&apos;m safe
                      </button>
                    ) : null}
                    <button type="button" className="sos-radial__act sos-radial__act--done" onClick={close}>
                      Done
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          <CoreOrb
            ref={coreRef}
            def={persistFan ? DEF.panic : coreDef}
            p={persistFan ? 0 : coreP}
            phase={persistFan ? 'sent' : phase.step}
            ok={persistFan || (phase.step === 'sent' && !phase.error)}
            toggle={panicFan ? (fanExpanded ? 'expanded' : 'collapsed') : undefined}
            onTap={() => {
              if (panicFan) {
                togglePanicFan();
                return;
              }
              if (phase.step !== 'sending') close();
            }}
          />
        </div>

        {sheet ? (
          <div className="sos-sheet" role="dialog" aria-modal="true" aria-label="More emergency options">
            <button type="button" className="sos-sheet__scrim" aria-label="Close more options" tabIndex={-1} onClick={() => setSheet(false)} />
            <div className="sos-sheet__panel">
              <div className="sos-sheet__grab" aria-hidden />
              <div className="sos-sheet__head">
                <strong>More options</strong>
                <span className={`sos-sheet__tip${tapHint ? ' is-on' : ''}`} aria-live="polite">
                  {tapHint ? 'Press and hold to send' : 'Hold to send'}
                </span>
                <button type="button" className="sos-sheet__x" aria-label="Close more options" onClick={() => setSheet(false)}>
                  <CloseIcon />
                </button>
              </div>
              <ul className="sos-sheet__list">
                {moreDefs.map((d) => (
                  <li key={d.kind}>
                    <HoldControl
                      def={d}
                      className={`sos-sheet__row sos-tone--${d.tone}${isHeld(d) ? ' is-holding' : ''}`}
                      silent={d.kind === 'silent'}
                      {...hold}
                    >
                      <span className="sos-sheet__fill" aria-hidden />
                      <span className="sos-sheet__ico" aria-hidden>
                        {d.icon}
                      </span>
                      <span className="sos-sheet__txt">
                        <b>{d.label}</b>
                        <small>{isHeld(d) ? 'Keep holding…' : d.hint}</small>
                      </span>
                    </HoldControl>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    className="sos-sheet__row sos-tone--danger"
                    onClick={() => {
                      setSheet(false);
                      startControlRoomVoiceCall();
                    }}
                  >
                    <span className="sos-sheet__ico" aria-hidden>
                      <PhoneIcon />
                    </span>
                    <span className="sos-sheet__txt">
                      <b>Call control room</b>
                      <small>{CONTROL_ROOM_LINE.display} · 24/7</small>
                    </span>
                  </button>
                </li>

              </ul>
            </div>
          </div>
        ) : null}
      </div>
    ) : null;

  return (
    <>
      {trigger}
      {orbHint && !open ? (
        <span className="sos-orb-hint" role="status">
          Press and hold SOS to send Panic
        </span>
      ) : null}
      {mounted && overlay ? createPortal(overlay, document.body) : null}
    </>
  );
}

/** Optional classification offered on the panic screen after the generic Panic was sent. */
const PANIC_TYPES = [
  { key: 'MEDICAL', label: 'Medical' },
  { key: 'HIJACK', label: 'Hijack / Armed robbery' },
  { key: 'BREAK_IN', label: 'Break-in' },
  { key: 'FIRE', label: 'Fire' },
  { key: 'OTHER', label: 'Other' },
] as const;

const PANIC_TYPE_SHORT: Record<(typeof PANIC_TYPES)[number]['key'], string> = {
  MEDICAL: 'Medical',
  HIJACK: 'Hijack',
  BREAK_IN: 'Break-in',
  FIRE: 'Fire',
  OTHER: 'Other',
};
const PANIC_TYPE_TONE: Record<(typeof PANIC_TYPES)[number]['key'], string> = {
  MEDICAL: 'medical',
  HIJACK: 'danger',
  BREAK_IN: 'home',
  FIRE: 'fire',
  OTHER: 'vehicle',
};
const PANIC_TYPE_ICON: Record<(typeof PANIC_TYPES)[number]['key'], string> = {
  MEDICAL: '✚',
  HIJACK: '⚠',
  BREAK_IN: '⌂',
  FIRE: '♨',
  OTHER: '•••',
};

/** A tap shorter than this (that never completed) shows "Press and hold to send". */
const TAP_MS = 350;

function buzz(ms: number) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* unsupported */
    }
  }
}

/**
 * Press-and-hold button: pointer or Space/Enter. Fills `--sos-p` (0–360deg and
 * 0–100%) while held, cancels on early release, calls onDone when full.
 * `silent` = no haptics (silent emergency must not buzz).
 */
function HoldControl({
  def,
  className,
  style,
  silent,
  children,
  onProgress,
  onTap,
  onDone,
}: {
  def: SosDef;
  className: string;
  style?: CSSProperties;
  silent?: boolean;
  children: ReactNode;
  onProgress: (def: SosDef, p: number) => void;
  onTap: () => void;
  onDone: (def: SosDef) => void;
}) {
  const [p, setP] = useState(0);
  const raf = useRef<number | null>(null);
  const start = useRef(0);
  const active = useRef(false);

  const tick = (t: number) => {
    const v = Math.min(1, (t - start.current) / def.holdMs);
    setP(v);
    onProgress(def, v);
    if (v >= 1) {
      raf.current = null;
      active.current = false;
      if (!silent) buzz(60);
      onDone(def);
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };
  const pressRef = useRef<HoldPress | null>(null);
  const endRef = useRef<(c: boolean) => void>(() => {});
  const beginRef = useRef<() => void>(() => {});
  if (!pressRef.current) {
    pressRef.current = createHoldPress({
      begin: () => beginRef.current(),
      finish: (c) => endRef.current(c),
      isActive: () => active.current,
    });
  }
  const press = pressRef.current;

  const begin = () => {
    if (active.current) return;
    active.current = true;
    start.current = performance.now();
    if (!silent) buzz(15);
    raf.current = requestAnimationFrame(tick);
  };
  const end = (cancelled: boolean) => {
    if (!active.current) return;
    active.current = false;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    const held = performance.now() - start.current;
    setP(0);
    onProgress(def, 0);
    if (!cancelled && held < TAP_MS) onTap();
  };
  beginRef.current = begin;
  endRef.current = end;
  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);

  return (
    <button
      type="button"
      className={`${className}${p > 0 ? ' is-holding' : ''}`}
      style={{ ...style, ['--sos-p' as string]: `${p * 360}deg`, ['--sos-pct' as string]: `${p * 100}%` } as CSSProperties}
      aria-label={`${def.label}. Press and hold ${Math.round(def.holdMs / 100) / 10} seconds to send. ${def.hint}`}
      onPointerDown={press.down}
      onPointerUp={press.up}
      onPointerCancel={press.cancel}
      onLostPointerCapture={press.lost}
      onPointerLeave={press.leave}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e: RKeyboardEvent) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e: RKeyboardEvent) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          end(false);
        }
      }}
      onBlur={() => end(true)}
    >
      {children}
    </button>
  );
}

/** The SOS button drawn in place while the menu is open. Mirrors the type being held, then shows Sending / Received. Tap closes. */
function CoreOrb({
  ref,
  def,
  p,
  phase,
  ok,
  onTap,
  toggle,
}: {
  ref: Ref<HTMLButtonElement>;
  def: SosDef | null;
  p: number;
  phase: Phase['step'];
  ok: boolean;
  onTap: () => void;
  /** SEC-15: active panic — the RECEIVED button toggles the round type buttons. */
  toggle?: 'expanded' | 'collapsed';
}) {
  const label = phase === 'sending' ? 'Sending' : phase === 'sent' ? (ok ? 'Received' : 'Failed') : def ? 'Hold' : 'SOS';
  return (
    <button
      ref={ref}
      type="button"
      className={`sos-radial__core${def ? ` sos-tone--${def.tone} is-typed` : ''} is-${phase}${p > 0 ? ' is-holding' : ''}`}
      style={{ ['--sos-p' as string]: `${p * 360}deg` }}
      aria-label={toggle ? (toggle === 'expanded' ? 'Panic received. Hide emergency options' : 'Panic received. Show emergency options') : phase === 'sending' ? 'Sending alert' : 'Close emergency menu'}
      aria-expanded={toggle ? toggle === 'expanded' : undefined}
      data-received-toggle={toggle}
      disabled={phase === 'sending'}
      onClick={onTap}
    >
      <span className="sos-radial__core-prog" aria-hidden />
      <span className="sos-radial__core-face" aria-hidden>
        {phase === 'sending' ? (
          <span className="sos-radial__spin" />
        ) : phase === 'sent' ? (
          ok ? <CheckIcon /> : <PanicAlertIcon className={ICON_CLS} />
        ) : def ? (
          def.icon
        ) : (
          <span className="sos-orb__ring" />
        )}
        <span className="sos-radial__core-label">{label}</span>
      </span>
    </button>
  );
}

'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BasemapSwitcher, useBasemapStyle } from '@/components/maps/BasemapSwitcher';
import {
  playDispatchRing,
  playNotificationChime,
  sendBrowserNotification,
  stopAllAlertSounds,
  unlockAlertAudio,
} from '@/lib/alert-feedback';
import { FAMILY_HOME, distanceM } from '@/lib/family-map-data';
import {
  deviceMapsUrl,
  setOfficerDispatchStatus,
  syncVehicleImmobiliserState,
  useLivePanic,
} from '@/lib/live-panic-store';
import type { PatrolCheckpoint } from './OfficerLiveMapCanvas';

const OfficerMap = dynamic(() => import('./OfficerLiveMapCanvas'), {
  ssr: false,
  loading: () => <div className="portal-live__loading">Loading patrol map…</div>,
});

const PATROL_SPOTS: PatrolCheckpoint[] = [
  { id: 'cp-1', order: 1, name: 'Sunnyvale Gate', address: '12 Jacaranda Close, Sunnyvale Estate', lat: FAMILY_HOME.lat + 0.0022, lng: FAMILY_HOME.lng - 0.0031 },
  { id: 'cp-2', order: 2, name: 'North Perimeter', address: 'Palm Boulevard North, Umhlanga Ridge', lat: FAMILY_HOME.lat + 0.0075, lng: FAMILY_HOME.lng + 0.0042 },
  { id: 'cp-3', order: 3, name: 'Shopping Centre', address: 'Main Road Entrance, Sunnyvale', lat: FAMILY_HOME.lat + 0.0012, lng: FAMILY_HOME.lng - 0.0112 },
  { id: 'cp-4', order: 4, name: 'Office Park', address: 'Riverside Office Park, Block C', lat: FAMILY_HOME.lat - 0.0078, lng: FAMILY_HOME.lng + 0.0068 },
  { id: 'cp-5', order: 5, name: 'South Exit', address: 'La Lucia Ridge Access, Umhlanga', lat: FAMILY_HOME.lat - 0.0052, lng: FAMILY_HOME.lng - 0.0058 },
];

const SHIFT_KEY = '4ds-officer-shift-v1';

type CheckpointPhoto = { dataUrl: string; time: string };

function fmtDist(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

export function OfficerMapHome() {
  const [mapStyle, setMapStyle] = useBasemapStyle();
  const [officerPos, setOfficerPos] = useState<{ lat: number; lng: number }>({
    lat: FAMILY_HOME.lat - 0.0016,
    lng: FAMILY_HOME.lng - 0.0012,
  });
  const [onShift, setOnShift] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [photos, setPhotos] = useState<Record<string, CheckpointPhoto>>({});
  const [selectedCpId, setSelectedCpId] = useState<string | null>(null);
  const [dispatchExpanded, setDispatchExpanded] = useState(true);
  const [focusNonce, setFocusNonce] = useState(0);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Restore shift state from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SHIFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { onShift?: boolean; completedIds?: string[] };
        setOnShift(Boolean(parsed.onShift));
        if (Array.isArray(parsed.completedIds)) setCompletedIds(parsed.completedIds);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SHIFT_KEY, JSON.stringify({ onShift, completedIds }));
    } catch {
      /* ignore */
    }
  }, [onShift, completedIds]);

  // Officer live GPS (with Umhlanga/Sunnyvale demo fallback)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => setOfficerPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        /* keep demo position */
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // STRICTLY only show panics confirmed by the Control Room!
  const livePanic = useLivePanic();
  const confirmedPanic =
    livePanic &&
    livePanic.active &&
    livePanic.confirmedByControlRoom &&
    livePanic.officerStatus !== 'RESOLVED' &&
    livePanic.officerStatus !== 'DECLINED'
      ? livePanic
      : null;

  // Ring + SOS vibrate + browser notification while a confirmed panic awaits Accept/Decline
  const rungId = useRef<string | null>(null);
  useEffect(() => {
    if (confirmedPanic && confirmedPanic.officerStatus === 'PENDING') {
      if (rungId.current !== confirmedPanic.incidentId) {
        rungId.current = confirmedPanic.incidentId;
        playDispatchRing();
        sendBrowserNotification(
          `Confirmed Dispatch · ${confirmedPanic.emergencyType}`,
          `${confirmedPanic.clientName} — ${confirmedPanic.address}`,
          { tone: 'panic', forceBanner: true },
        );
      }
      return () => stopAllAlertSounds();
    }
    if (!confirmedPanic || confirmedPanic.officerStatus !== 'PENDING') {
      stopAllAlertSounds();
    }
  }, [confirmedPanic?.incidentId, confirmedPanic?.officerStatus]);

  // Closest uncompleted patrol checkpoint using Haversine distance
  const uncompleted = useMemo(
    () => PATROL_SPOTS.filter((c) => !completedIds.includes(c.id)),
    [completedIds],
  );
  const closestUncompleted = useMemo(() => {
    if (!uncompleted.length) return null;
    return [...uncompleted].sort((a, b) => distanceM(officerPos, a) - distanceM(officerPos, b))[0];
  }, [uncompleted, officerPos]);

  const activeCheckpoint = useMemo(() => {
    if (selectedCpId) {
      const found = uncompleted.find((c) => c.id === selectedCpId);
      if (found) return found;
    }
    return closestUncompleted;
  }, [selectedCpId, uncompleted, closestUncompleted]);

  function startShift() {
    unlockAlertAudio();
    setOnShift(true);
    setFocusNonce((n) => n + 1);
  }

  function endShift() {
    setOnShift(false);
    setSelectedCpId(null);
  }

  function startNewRound() {
    setCompletedIds([]);
    setPhotos({});
    setSelectedCpId(null);
    setFocusNonce((n) => n + 1);
  }

  function completeCurrentCheckpoint() {
    if (!activeCheckpoint) return;
    playNotificationChime();
    setCompletedIds((prev) => (prev.includes(activeCheckpoint.id) ? prev : [...prev, activeCheckpoint.id]));
    setSelectedCpId(null);
    setFocusNonce((n) => n + 1);
  }

  function onPhotoCapture(files: FileList | null) {
    if (!files?.[0] || !activeCheckpoint) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setPhotos((prev) => ({
        ...prev,
        [activeCheckpoint.id]: { dataUrl: String(reader.result), time: now },
      }));
    };
    reader.readAsDataURL(file);
  }

  function acceptDispatch() {
    stopAllAlertSounds();
    setOfficerDispatchStatus('ACCEPTED');
    setDispatchExpanded(true);
    setFocusNonce((n) => n + 1);
  }

  function declineDispatch() {
    stopAllAlertSounds();
    setOfficerDispatchStatus('DECLINED');
  }

  const activePhoto = activeCheckpoint ? photos[activeCheckpoint.id] : undefined;
  const dispatchAccepted = Boolean(confirmedPanic && confirmedPanic.officerStatus !== 'PENDING');

  return (
    <div className={`portal-live fmap-screen map-style--${mapStyle}`} data-officer-map>
      {/* Pinned top floating bar */}
      <div className="portal-live__top">
        <div className={`portal-live-pill${confirmedPanic ? ' is-panic' : ''}`}>
          <span className="portal-live-pill__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
            </svg>
          </span>
          <span className="portal-live-pill__text">
            <strong>{confirmedPanic ? 'Confirmed Panic' : onShift ? 'On Shift · Patrol' : 'Field Officer'}</strong>
            <small>
              {confirmedPanic
                ? confirmedPanic.clientName
                : onShift
                  ? `${completedIds.length}/${PATROL_SPOTS.length} checkpoints done`
                  : 'Off shift · ready'}
            </small>
          </span>
        </div>
        <div className="portal-live__tools">
          <BasemapSwitcher value={mapStyle} onChange={setMapStyle} className="portal-live-bm" />
        </div>
      </div>

      {/* Confirmed Control-Room Panic Banner on top (shows even during active patrol!) */}
      {confirmedPanic && confirmedPanic.officerStatus === 'PENDING' ? (
        <div className="fmap-panic-banner" role="alertdialog" aria-label="Confirmed emergency dispatch" data-officer-panic-banner>
          <div className="fmap-panic-banner__head">
            <span className="fmap-panic-banner__dot" aria-hidden />
            <div>
              <strong>CONFIRMED PANIC · {confirmedPanic.emergencyType}</strong>
              <small>{confirmedPanic.clientName} · {confirmedPanic.address}</small>
            </div>
          </div>
          <div className="fmap-panic-banner__actions">
            <button type="button" className="fmap-btn fmap-btn--ghost" onClick={declineDispatch} data-dispatch-decline>
              Decline
            </button>
            <button type="button" className="fmap-btn fmap-btn--accept" onClick={acceptDispatch} data-dispatch-accept>
              Accept dispatch
            </button>
          </div>
        </div>
      ) : null}

      {/* Minimised pill to reopen Active Dispatch Panel */}
      {dispatchAccepted && !dispatchExpanded && confirmedPanic ? (
        <button
          type="button"
          className="fmap-dispatch-pill"
          onClick={() => setDispatchExpanded(true)}
          data-reopen-dispatch
        >
          <i aria-hidden />
          <span>Active dispatch · {confirmedPanic.clientName} · Tap to open</span>
        </button>
      ) : null}

      {/* Full-screen map */}
      <div className="portal-live__map">
        <OfficerMap
          officerPos={officerPos}
          onShift={onShift}
          checkpoints={PATROL_SPOTS}
          completedIds={completedIds}
          nextCheckpoint={activeCheckpoint}
          activeDispatch={confirmedPanic}
          mapStyle={mapStyle}
          focusNonce={focusNonce}
          onPickCheckpoint={(cp) => {
            setSelectedCpId(cp.id);
            setFocusNonce((n) => n + 1);
          }}
        />
      </div>

      {/* Active Dispatch Panel (when accepted & expanded) */}
      {dispatchAccepted && dispatchExpanded && confirmedPanic ? (
        <div className="portal-live-sheet fmap-sheet fmap-sheet--dispatch" data-active-dispatch-panel>
          <div className="fmap-sheet__head">
            <div>
              <span className="fmap-kicker fmap-kicker--red">CONFIRMED DISPATCH · {confirmedPanic.officerStatus.replace('_', ' ')}</span>
              <h3>{confirmedPanic.clientName} — {confirmedPanic.emergencyType}</h3>
              <p className="fmap-addr">{confirmedPanic.address}</p>
            </div>
            <button type="button" className="fmap-close" aria-label="Minimise dispatch panel" onClick={() => setDispatchExpanded(false)}>
              −
            </button>
          </div>

          <div className="fmap-track-row">
            <span className="fmap-chip fmap-chip--red">
              <i /> Live Phone GPS
            </span>
            <span className="fmap-chip fmap-chip--red">
              <i /> {confirmedPanic.vehicleName} · {confirmedPanic.immobilised ? 'Immobilised' : `${Math.round(confirmedPanic.vehicleSpeedKph)} km/h`}
            </span>
          </div>

          <div className="fmap-actions-row">
            <a
              className="fmap-btn fmap-btn--maps"
              href={deviceMapsUrl(confirmedPanic.phoneLat, confirmedPanic.phoneLng)}
              target="_blank"
              rel="noopener noreferrer"
              data-open-maps
            >
              Open in Maps
            </a>
            <button
              type="button"
              className={`fmap-btn ${confirmedPanic.immobilised ? 'fmap-btn--ok' : 'fmap-btn--warn'}`}
              onClick={() => syncVehicleImmobiliserState(confirmedPanic.vehicleId, !confirmedPanic.immobilised)}
              data-officer-immobilise
            >
              {confirmedPanic.immobilised ? 'Release immobiliser' : 'Immobilise vehicle'}
            </button>
          </div>

          <div className="fmap-status-row">
            <button
              type="button"
              className={`fmap-step${confirmedPanic.officerStatus === 'EN_ROUTE' ? ' is-on' : ''}`}
              onClick={() => setOfficerDispatchStatus('EN_ROUTE')}
            >
              En route
            </button>
            <button
              type="button"
              className={`fmap-step${confirmedPanic.officerStatus === 'ON_SCENE' ? ' is-on' : ''}`}
              onClick={() => setOfficerDispatchStatus('ON_SCENE')}
            >
              On scene
            </button>
            <button
              type="button"
              className="fmap-step fmap-step--resolve"
              onClick={() => setOfficerDispatchStatus('RESOLVED')}
            >
              Resolved
            </button>
          </div>
        </div>
      ) : (
        /* Bottom Shift & Patrol Card */
        <div className="portal-live-sheet fmap-sheet" data-officer-patrol-card>
          {!onShift ? (
            <div className="fmap-offshift">
              <div>
                <strong>Off shift</strong>
                <small>Start your shift to view patrol checkpoints and live routing.</small>
              </div>
              <button type="button" className="fmap-btn fmap-btn--primary" onClick={startShift} data-start-shift>
                Start shift
              </button>
            </div>
          ) : activeCheckpoint ? (
            <>
              <div className="fmap-sheet__head">
                <div>
                  <span className="fmap-kicker">
                    CHECKPOINT {activeCheckpoint.order} OF {PATROL_SPOTS.length} · {fmtDist(distanceM(officerPos, activeCheckpoint))} AWAY
                  </span>
                  <h3>{activeCheckpoint.name}</h3>
                  <p className="fmap-addr">{activeCheckpoint.address}</p>
                </div>
                <button type="button" className="fmap-endshift" onClick={endShift}>
                  End shift
                </button>
              </div>

              {activePhoto ? (
                <div className="fmap-photo-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={activePhoto.dataUrl} alt="Checkpoint proof" />
                  <span>Photo captured · {activePhoto.time}</span>
                </div>
              ) : null}

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  onPhotoCapture(e.target.files);
                  e.target.value = '';
                }}
              />

              <div className="fmap-actions-row">
                <button
                  type="button"
                  className="fmap-btn fmap-btn--ghost"
                  onClick={() => photoInputRef.current?.click()}
                  data-patrol-photo
                >
                  {activePhoto ? 'Retake photo' : 'Photo capture'}
                </button>
                <a
                  className="fmap-btn fmap-btn--maps"
                  href={deviceMapsUrl(activeCheckpoint.lat, activeCheckpoint.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in Maps
                </a>
                <button
                  type="button"
                  className="fmap-btn fmap-btn--primary"
                  onClick={completeCurrentCheckpoint}
                  data-patrol-next
                >
                  Complete &amp; Next
                </button>
              </div>
            </>
          ) : (
            <div className="fmap-offshift">
              <div>
                <strong>Patrol round complete</strong>
                <small>All {PATROL_SPOTS.length} checkpoints verified.</small>
              </div>
              <div className="fmap-actions-row">
                <button type="button" className="fmap-btn fmap-btn--primary" onClick={startNewRound}>
                  Start new round
                </button>
                <button type="button" className="fmap-btn fmap-btn--ghost" onClick={endShift}>
                  End shift
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

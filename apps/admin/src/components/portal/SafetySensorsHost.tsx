'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clientApi } from '@/lib/api-client';
import { getSession } from '@/lib/auth';
import { playSosAlert, sendBrowserNotification, stopAllAlertSounds, unlockAlertAudio } from '@/lib/alert-feedback';
import {
  NATIVE_HARDWARE_SOS_EVENT,
  TEST_CRASH_EVENT,
  TEST_FIVE_PRESS_EVENT,
  impactMagnitude,
  useSafetySensors,
} from '@/lib/crash-detection';
import { FAMILY_HOME } from '@/lib/family-map-data';
import { recordClientPanic, startLivePhoneTracking } from '@/lib/live-panic-store';
import { setActivePanic } from '@/lib/sos-active';

const CRASH_THRESHOLD_MS2 = 28; // ~2.85G net impact above gravity
const COOLDOWN_MS = 20_000;

/**
 * Global client safety sensors mount:
 * - Automatic Crash Detection via DeviceMotionEvent (15s countdown overlay with alarm + vibration)
 * - 5-Press Hardware SOS (native Capacitor event + 5 rapid Escape/Volume key presses fallback)
 */
export function SafetySensorsHost() {
  const sensors = useSafetySensors();
  const [countdown, setCountdown] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const lastTrigger = useRef(0);
  const keyPresses = useRef<number[]>([]);
  const sendingRef = useRef(false);

  useEffect(() => setMounted(true), []);

  const triggerSosNow = useCallback(async (source: 'crash' | 'hardware_5press') => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setCountdown(null);
    unlockAlertAudio();
    playSosAlert(true);
    const label = source === 'crash' ? 'Crash Detected · Auto SOS' : '5-Press Hardware SOS';
    const session = getSession('client');
    const clientName = session?.user
      ? `${session.user.firstName ?? ''} ${session.user.lastName ?? ''}`.trim() || 'Demo Client'
      : 'Demo Client';
    let incidentId = `demo-inc-${Date.now()}`;
    try {
      const res = await clientApi.post<{ data?: { id?: string; publicRef?: string } }>('/client/panic', {
        silent: false,
        source: label,
        category: source === 'crash' ? 'CRASH' : 'HARDWARE_SOS',
      });
      if (res?.data?.id) incidentId = res.data.id;
      setActivePanic({
        incidentId,
        ref: res?.data?.publicRef ?? null,
        picked: source === 'crash' ? 'MEDICAL' : null,
        pickedLabel: label,
        fanOpen: false,
      });
    } catch {
      setActivePanic({
        incidentId,
        ref: null,
        picked: null,
        pickedLabel: label,
        fanOpen: false,
      });
    }
    recordClientPanic({
      incidentId,
      clientName,
      emergencyType: label,
      source,
      address: '12 Jacaranda Close, Sunnyvale Estate',
      phoneLat: FAMILY_HOME.lat + 0.001,
      phoneLng: FAMILY_HOME.lng + 0.0012,
    });
    startLivePhoneTracking(incidentId, (lat, lng, address) => {
      void clientApi.post('/client/panic/location', { incidentId, lat, lng, address }).catch(() => undefined);
    });
    sendBrowserNotification(label, 'SOS alert sent to control room with live phone GPS.', {
      tone: 'panic',
      forceBanner: true,
    });
    window.setTimeout(() => {
      sendingRef.current = false;
    }, 3000);
  }, []);

  const startCrashCountdown = useCallback(() => {
    const now = Date.now();
    if (now - lastTrigger.current < 3000) return;
    lastTrigger.current = now;
    unlockAlertAudio();
    playSosAlert(true);
    setCountdown(15);
    sendBrowserNotification('Possible crash detected', 'Tap "I\'m OK · Cancel" within 15 seconds to cancel SOS.', {
      tone: 'panic',
      forceBanner: true,
    });
  }, []);

  // Countdown tick
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      void triggerSosNow('crash');
      return;
    }
    const t = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [countdown, triggerSosNow]);

  // DeviceMotionEvent crash detection
  useEffect(() => {
    if (!sensors.crashEnabled || typeof window === 'undefined') return;
    const onMotion = (e: DeviceMotionEvent) => {
      const now = Date.now();
      if (now - lastTrigger.current < COOLDOWN_MS) return;
      if (impactMagnitude(e) >= CRASH_THRESHOLD_MS2) {
        startCrashCountdown();
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [sensors.crashEnabled, startCrashCountdown]);

  // 5-Press Hardware SOS (native bridge + 5 rapid Escape/Volume presses web fallback)
  useEffect(() => {
    if (!sensors.hardwareSosEnabled || typeof window === 'undefined') return;
    const onNative = () => {
      void triggerSosNow('hardware_5press');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'AudioVolumeDown' && e.key !== 'AudioVolumeUp') return;
      const now = Date.now();
      keyPresses.current = [...keyPresses.current.filter((t) => now - t < 2500), now];
      if (keyPresses.current.length >= 5) {
        keyPresses.current = [];
        void triggerSosNow('hardware_5press');
      }
    };
    window.addEventListener(NATIVE_HARDWARE_SOS_EVENT, onNative);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener(NATIVE_HARDWARE_SOS_EVENT, onNative);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sensors.hardwareSosEnabled, triggerSosNow]);

  // Settings test buttons
  useEffect(() => {
    const onTestCrash = () => startCrashCountdown();
    const onTestFive = () => void triggerSosNow('hardware_5press');
    window.addEventListener(TEST_CRASH_EVENT, onTestCrash);
    window.addEventListener(TEST_FIVE_PRESS_EVENT, onTestFive);
    return () => {
      window.removeEventListener(TEST_CRASH_EVENT, onTestCrash);
      window.removeEventListener(TEST_FIVE_PRESS_EVENT, onTestFive);
    };
  }, [startCrashCountdown, triggerSosNow]);

  function cancelCrash() {
    setCountdown(null);
    stopAllAlertSounds();
  }

  if (!mounted || countdown === null) return null;

  return createPortal(
    <div className="crash-ov" role="alertdialog" aria-modal="true" aria-labelledby="crash-ov-title" data-crash-overlay>
      <div className="crash-ov__card">
        <span className="crash-ov__pulse" aria-hidden>
          <strong>{countdown}</strong>
          <small>sec</small>
        </span>
        <h2 id="crash-ov-title">Possible crash detected</h2>
        <p>Sending SOS and live phone GPS to the control room in {countdown}s.</p>
        <div className="crash-ov__actions">
          <button type="button" className="crash-ov__btn crash-ov__btn--ok" onClick={cancelCrash} data-crash-cancel>
            I&apos;m OK · Cancel
          </button>
          <button type="button" className="crash-ov__btn crash-ov__btn--sos" onClick={() => void triggerSosNow('crash')} data-crash-send>
            Send SOS now
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

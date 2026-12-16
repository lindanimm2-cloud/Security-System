'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { DEMO_VEHICLES, haversineKm } from '@/lib/nexus-demo/fleet';

type Phase = 'idle' | 'locating' | 'sending' | 'done' | 'error';

/**
 * Public page opened from the WhatsApp "confirm you're at the vehicle" link.
 * Reads the phone's GPS fix, posts it to /api/whatsapp/confirm (live webhook
 * sessions) and broadcasts it to the in-dashboard simulator (demo).
 */
export function DriverConfirm() {
  const sp = useSearchParams();
  const token = sp.get('t') ?? '';
  const vehicleId = sp.get('v') ?? '';
  const phone = sp.get('p') ?? '';
  const vehicle = DEMO_VEHICLES.find((v) => v.id === vehicleId) ?? null;
  const [phase, setPhase] = useState<Phase>('idle');
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(lat: number, lng: number) {
    setPhase('sending');
    const local = vehicle ? Math.round(haversineKm(vehicle, { lat, lng }) * 1000) : null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('nx-wa');
        ch.postMessage({ type: 'confirm', token, lat, lng });
        ch.close();
      }
      const res = await fetch('/api/whatsapp/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, vehicleId, lat, lng }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; distanceM?: number | null; error?: string };
      if (!res.ok || json.ok === false) {
        setDistanceM(json.distanceM ?? local);
        setError(json.error ?? 'Could not confirm your location.');
        setPhase('error');
        return;
      }
      setDistanceM(json.distanceM ?? local);
      setPhase('done');
    } catch {
      setDistanceM(local);
      setError('No connection — try again.');
      setPhase('error');
    }
  }

  function useGps() {
    setError(null);
    if (!navigator.geolocation) {
      setError('Location is not available on this device.');
      setPhase('error');
      return;
    }
    setPhase('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => void submit(pos.coords.latitude, pos.coords.longitude),
      () => {
        setError('Location permission was denied. Allow location for this site and try again.');
        setPhase('error');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  function useDemo() {
    if (!vehicle) return;
    // ~12 m from the tracker — demo only
    void submit(vehicle.lat + 0.0001, vehicle.lng + 0.00004);
  }

  const busy = phase === 'locating' || phase === 'sending';
  const masked = phone ? phone.replace(/\d(?=\d{3})/g, '•') : '';

  return (
    <main className="nx-confirm">
      <div className="nx-confirm__card">
        <div className="nx-eyebrow" style={{ color: '#a1a1aa' }}>4DS · Driver sign-in</div>
        <div className="nx-confirm__ring" aria-hidden>
          {phase === 'done' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.2 4.2L19 7" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
          )}
        </div>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>
            {phase === 'done' ? 'Location confirmed' : 'Confirm you’re at the vehicle'}
          </h1>
          <p style={{ margin: '6px 0 0', color: '#a1a1aa', fontSize: 13.5 }}>
            {phase === 'done'
              ? `You're ${distanceM ?? '—'} m from the tracker. Head back to WhatsApp to choose how long you'll drive.`
              : "We'll match your phone's location to the vehicle tracker. Your location is used once and not stored on your phone."}
          </p>
        </div>

        {vehicle ? (
          <div className="nx-confirm__veh">
            <div
              style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'rgba(52,211,153,.12)', color: '#34d399' }}
              aria-hidden
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M5 16h14M6 16l1.5-5.2A2 2 0 0 1 9.4 9.3h5.2a2 2 0 0 1 1.9 1.5L18 16v3H6z" />
                <circle cx="8.5" cy="16.5" r="1.2" />
                <circle cx="15.5" cy="16.5" r="1.2" />
              </svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 650 }}>{vehicle.name}</div>
              <div style={{ fontSize: 12.5, color: '#a1a1aa' }}>
                {vehicle.registration} · {vehicle.address}
              </div>
            </div>
          </div>
        ) : (
          <div className="nx-confirm__veh" style={{ color: '#fbbf24', fontSize: 13 }}>
            This link is missing its vehicle. Ask the bot to send a new one.
          </div>
        )}

        {phase !== 'done' ? (
          <>
            <button type="button" className="nx-confirm__btn" onClick={useGps} disabled={busy || !token}>
              {phase === 'locating' ? 'Getting your location…' : phase === 'sending' ? 'Confirming…' : 'Share my location'}
            </button>
            {error ? (
              <p role="alert" style={{ margin: 0, color: '#f87171', fontSize: 13 }}>
                {error}
              </p>
            ) : null}
            {vehicle ? (
              <button type="button" className="nx-confirm__link" onClick={useDemo} disabled={busy}>
                Demo: use a location next to the vehicle
              </button>
            ) : null}
          </>
        ) : (
          <a className="nx-confirm__btn" href="https://wa.me/" style={{ textDecoration: 'none' }}>
            Back to WhatsApp
          </a>
        )}
        <p style={{ margin: 0, fontSize: 11.5, color: '#71717a' }}>
          {masked ? `Signed in as ${masked} · ` : ''}Link expires after 10 minutes.
        </p>
      </div>
    </main>
  );
}

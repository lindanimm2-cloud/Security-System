'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_VEHICLES, demoTrips, type DemoVehicle } from '@/lib/nexus-demo/fleet';
import { NxIcon } from './ui';

const ReplayMap = dynamic(() => import('./ReplayMap'), { ssr: false, loading: () => <div className="nx-replay__map nx-skeleton" /> });

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false });
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function TripReplay({ vehicles = DEMO_VEHICLES, initialVehicle }: { vehicles?: DemoVehicle[]; initialVehicle?: string }) {
  const [vid, setVid] = useState(initialVehicle ?? vehicles[0].id);
  const [dayOff, setDayOff] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const day = useMemo(() => new Date(Date.now() - dayOff * 864e5), [dayOff]);
  const trips = useMemo(() => (mounted ? demoTrips(vid, day) : []), [vid, day, mounted]);
  const [tid, setTid] = useState<string | null>(null);
  const trip = trips.find((t) => t.id === tid) ?? trips[0];
  const pts = trip?.points ?? [];
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(8);
  const [follow, setFollow] = useState(true);
  const raf = useRef<number | null>(null);
  const vehicle = vehicles.find((v) => v.id === vid) ?? vehicles[0];

  useEffect(() => {
    setI(0);
    setPlaying(false);
  }, [trip?.id]);

  useEffect(() => {
    if (!playing || pts.length < 2) return;
    let last = performance.now();
    let acc = 0;
    const step = (now: number) => {
      acc += ((now - last) / 1000) * rate;
      last = now;
      setI((cur) => {
        let n = cur;
        while (n < pts.length - 1 && pts[n + 1].t - pts[cur].t <= acc) n += 1;
        if (n !== cur) acc = 0;
        if (n >= pts.length - 1) setPlaying(false);
        return n;
      });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [playing, rate, pts]);

  const p = pts[Math.min(i, pts.length - 1)];
  const dist = useMemo(() => {
    let d = 0;
    for (let k = 1; k <= i && k < pts.length; k += 1) d += haversine(pts[k - 1], pts[k]);
    return d;
  }, [i, pts]);
  const total = pts.length ? pts[pts.length - 1].t : 1;
  const maxV = Math.max(1, ...pts.map((q) => q.speedKph));
  const spark = pts.map((q, k) => `${k ? 'L' : 'M'}${((q.t / total) * 1000).toFixed(1)},${(30 - (q.speedKph / maxV) * 28).toFixed(1)}`).join(' ');
  const clock = trip && p ? new Date(new Date(trip.startIso).getTime() + p.t * 1000) : null;

  return (
    <div className="nx-replay">
      <aside className="nx-card nx-replay__side">
        <div className="nx-replay__filters">
          <label className="nx-field">
            Vehicle
            <select value={vid} onChange={(e) => { setVid(e.target.value); setTid(null); }}>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.registration}
                </option>
              ))}
            </select>
          </label>
          <div className="nx-seg" role="group" aria-label="Day">
            {['Today', 'Yesterday', '2 days ago'].map((l, k) => (
              <button key={l} type="button" className={dayOff === k ? 'is-on' : ''} onClick={() => { setDayOff(k); setTid(null); }}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <ul className="nx-replay__trips">
          {trips.map((t) => (
            <li key={t.id}>
              <button type="button" className={t.id === trip?.id ? 'is-on' : ''} onClick={() => setTid(t.id)}>
                <span className="nx-replay__trip-time">
                  {hhmm(t.startIso)}–{hhmm(t.endIso)}
                </span>
                <span className="nx-replay__trip-route">
                  {t.from} → {t.to}
                </span>
                <span className="nx-replay__trip-meta">
                  {t.distanceKm.toFixed(1)} km · max {t.maxSpeedKph} km/h · score {t.score}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <a className="btn btn-sm btn-secondary" href={`/api/reports/trip?vehicle=${vid}&date=${ymd(day)}&download=1`}>
          <NxIcon name="download" /> Day report (PDF)
        </a>
      </aside>
      <section className="nx-replay__stage">
        <div className="nx-replay__map">
          {trip ? <ReplayMap tripId={trip.id} points={pts} index={i} follow={follow && playing} kind={vehicle.kind} onPick={(k) => { setI(k); setPlaying(false); }} /> : null}
        </div>
        {trip && p ? (
          <div className="nx-replay__hud">
            <div className="nx-replay__gauges">
              <div className="nx-gauge">
                <small>Speed</small>
                <b>{Math.round(p.speedKph)} km/h</b>
              </div>
              <div className="nx-gauge">
                <small>Heading</small>
                <b>
                  <svg className="nx-replay__compass" viewBox="0 0 24 24" style={{ transform: `rotate(${p.headingDeg}deg)` }} aria-hidden>
                    <path d="M12 3l5 16-5-3-5 3z" fill="currentColor" />
                  </svg>
                  {COMPASS[Math.round(p.headingDeg / 45) % 8]}
                </b>
              </div>
              <div className="nx-gauge">
                <small>Altitude</small>
                <b>{Math.round(p.altitudeM)} m</b>
              </div>
              <div className="nx-gauge">
                <small>Distance</small>
                <b>{dist.toFixed(1)} km</b>
              </div>
              <div className="nx-gauge">
                <small>Event</small>
                <b className={p.event ? 'nx-warn' : ''}>{p.event ?? '—'}</b>
              </div>
            </div>
            <div className="nx-scrub">
              <button type="button" className="nx-scrub__play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (i >= pts.length - 1) setI(0); setPlaying(!playing); }}>
                <NxIcon name={playing ? 'pause' : 'play'} />
              </button>
              <div className="nx-scrub__track">
                <svg className="nx-scrub__spark" viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden>
                  <path d={spark} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                </svg>
                {pts.map((q, k) => (q.event ? <span key={k} className="nx-scrub__event" style={{ left: `${(q.t / total) * 100}%` }} title={q.event} /> : null))}
                <input type="range" min={0} max={pts.length - 1} value={i} onChange={(e) => { setI(Number(e.target.value)); setPlaying(false); }} aria-label="Trip position" />
              </div>
              <span className="nx-scrub__time">{clock ? clock.toLocaleTimeString('en-ZA', { hour12: false }) : ''}</span>
              <select className="nx-scrub__rate" value={rate} onChange={(e) => setRate(Number(e.target.value))} aria-label="Playback speed">
                {[1, 4, 8, 16, 32].map((r) => (
                  <option key={r} value={r}>
                    {r}×
                  </option>
                ))}
              </select>
              <button type="button" className={`btn btn-sm btn-ghost${follow ? ' is-on' : ''}`} onClick={() => setFollow(!follow)} title="Follow vehicle">
                <NxIcon name="pin" />
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

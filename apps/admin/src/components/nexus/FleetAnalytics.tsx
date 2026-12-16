'use client';

import { useEffect, useState } from 'react';
import { DEMO_VEHICLES, WEEK_DAYS, demoDashcamEvents, fleetWeekTotals } from '@/lib/nexus-demo/fleet';
import { NxBars, NxIcon, NxSpark } from './ui';

const REPORTS: Array<{ kind: string; title: string; sub: string; icon: 'route' | 'fuel' | 'shield' | 'video' }> = [
  { kind: 'distance-week', title: 'Distance', sub: 'Per vehicle, Mon–Sun', icon: 'route' },
  { kind: 'fuel-week', title: 'Fuel', sub: 'Litres and cost estimate', icon: 'fuel' },
  { kind: 'safety', title: 'Driver safety', sub: 'Scores and behaviour', icon: 'shield' },
  { kind: 'dashcam', title: 'Dashcam events', sub: 'AI alerts, last 24 h', icon: 'video' },
];

export function FleetAnalytics() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <div className="nx-fa" aria-busy />;
  const t = fleetWeekTotals();
  const ev = demoDashcamEvents();
  const util = DEMO_VEHICLES.map((v) => ({ v, km: v.weekKm.reduce((a, b) => a + b, 0), l: v.weekFuelL.reduce((a, b) => a + b, 0) })).sort((a, b) => b.km - a.km);
  const maxKm = Math.max(...util.map((u) => u.km));
  return (
    <div className="nx-fa">
      <div className="nx-fa__kpis">
        {[
          { l: 'Distance this week', v: `${t.totalKm.toLocaleString('en-ZA')} km`, s: t.km },
          { l: 'Fuel this week', v: `${t.totalFuel} L`, s: t.fuel },
          { l: 'Avg L/100 km', v: ((t.totalFuel / Math.max(1, t.totalKm)) * 100).toFixed(1), s: t.fuel.map((f, i) => (f / Math.max(1, t.km[i])) * 100) },
          { l: 'Safety score', v: `${t.avgScore}/100`, s: null },
          { l: 'Dashcam events', v: String(ev.length), s: null },
        ].map((k) => (
          <div key={k.l} className="nx-card nx-fa__kpi">
            <small>{k.l}</small>
            <b>{k.v}</b>
            {k.s ? <NxSpark values={k.s} height={34} /> : null}
          </div>
        ))}
      </div>
      <div className="nx-fa__grid">
        <section className="nx-card">
          <h2 className="nx-card__title">Distance by day</h2>
          <p className="nx-card__sub">All vehicles · km</p>
          <NxBars labels={WEEK_DAYS} values={t.km} format={(v) => `${Math.round(v)}`} />
        </section>
        <section className="nx-card">
          <h2 className="nx-card__title">Fuel by day</h2>
          <p className="nx-card__sub">All vehicles · litres</p>
          <NxBars labels={WEEK_DAYS} values={t.fuel} format={(v) => `${Math.round(v)}`} />
        </section>
        <section className="nx-card">
          <h2 className="nx-card__title">Utilisation</h2>
          <p className="nx-card__sub">Kilometres this week per vehicle</p>
          <ul className="nx-fa__util">
            {util.map(({ v, km, l }) => (
              <li key={v.id}>
                <span>
                  <b>{v.name}</b>
                  <small>{v.registration}</small>
                </span>
                <span className="nx-fa__bar">
                  <i style={{ width: `${(km / maxKm) * 100}%` }} />
                </span>
                <span className="nx-fa__num">
                  {km} km
                  <small>{l.toFixed(1)} L</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="nx-card">
          <h2 className="nx-card__title">Driver safety</h2>
          <p className="nx-card__sub">Lower scores need coaching</p>
          <table className="nx-table">
            <thead>
              <tr>
                <th>Driver</th>
                <th>Harsh</th>
                <th>Speeding</th>
                <th style={{ textAlign: 'right' }}>Score</th>
              </tr>
            </thead>
            <tbody>
              {[...DEMO_VEHICLES].sort((a, b) => a.safetyScore - b.safetyScore).map((v) => (
                <tr key={v.id}>
                  <td>
                    {v.driver}
                    <small className="nx-card__sub" style={{ display: 'block' }}>{v.registration}</small>
                  </td>
                  <td>{v.harshBraking}</td>
                  <td>{v.speeding}</td>
                  <td style={{ textAlign: 'right' }}>
                    <span className={`nx-chip ${v.safetyScore < 70 ? 'nx-chip--danger' : v.safetyScore < 82 ? 'nx-chip--warn' : 'nx-chip--ok'}`}>{v.safetyScore}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <section className="nx-card">
        <h2 className="nx-card__title">Reports</h2>
        <p className="nx-card__sub">Branded PDFs — download, or ask the AI assistant to email / WhatsApp them</p>
        <div className="nx-fa__reports">
          {REPORTS.map((r) => (
            <a key={r.kind} className="nx-fa__report" href={`/api/reports/fleet?kind=${r.kind}&download=1`}>
              <NxIcon name={r.icon} />
              <span>
                <b>{r.title}</b>
                <small>{r.sub}</small>
              </span>
              <NxIcon name="download" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

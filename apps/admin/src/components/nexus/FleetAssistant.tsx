'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_VEHICLES,
  WEEK_DAYS,
  dashcamEventLabel,
  demoDashcamEvents,
  demoTrips,
  findVehicle,
  fleetWeekTotals,
  mapsLink,
  type DemoVehicle,
} from '@/lib/nexus-demo/fleet';
import { NxBars, NxIcon, useNxToast } from './ui';

type Kpi = { label: string; value: string };
type ReportCard = {
  title: string;
  sub: string;
  kpis: Kpi[];
  path: string; // /api/reports/...
  filename: string;
  chart?: { labels: string[]; values: number[]; unit: string };
  rows?: Array<[string, string, string]>;
  mapUrl?: string;
};
type Msg = { id: number; role: 'user' | 'ai'; text: string; card?: ReportCard };

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function answer(q: string, fleet: DemoVehicle[]): Omit<Msg, 'id' | 'role'> {
  const s = q.toLowerCase();
  const veh = findVehicle(q) && fleet.includes(findVehicle(q) as DemoVehicle) ? (findVehicle(q) as DemoVehicle) : null;
  const day = /yesterday/.test(s) ? new Date(Date.now() - 864e5) : new Date();
  const dayLabel = /yesterday/.test(s) ? 'yesterday' : 'today';

  if (/trip|journey|route|report for|history/.test(s)) {
    const v = veh ?? fleet[0];
    const trips = demoTrips(v.id, day);
    const km = trips.reduce((a, t) => a + t.distanceKm, 0);
    const max = Math.max(0, ...trips.map((t) => t.maxSpeedKph));
    const score = trips.length ? Math.round(trips.reduce((a, t) => a + t.score, 0) / trips.length) : v.safetyScore;
    return {
      text: `Here is ${v.name}'s trip report for ${dayLabel}: ${trips.length} trips, ${km.toFixed(1)} km, top speed ${max} km/h.`,
      card: {
        title: `Trip report · ${v.registration}`,
        sub: `${v.name} · ${day.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'short' })}`,
        kpis: [
          { label: 'Trips', value: String(trips.length) },
          { label: 'Distance', value: `${km.toFixed(1)} km` },
          { label: 'Max speed', value: `${max} km/h` },
          { label: 'Score', value: `${score}/100` },
        ],
        rows: trips.slice(0, 5).map((t) => [
          new Date(t.startIso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false }),
          `${t.from} → ${t.to}`,
          `${t.distanceKm.toFixed(1)} km`,
        ]),
        path: `/api/reports/trip?vehicle=${v.id}&date=${ymd(day)}`,
        filename: `4DS-trip-${v.registration.replace(/\s+/g, '')}-${ymd(day)}.pdf`,
      },
    };
  }
  if (/fuel|litre|diesel|petrol/.test(s)) {
    const fuel = WEEK_DAYS.map((_, d) => Number(fleet.reduce((a, v) => a + v.weekFuelL[d], 0).toFixed(1)));
    const total = fuel.reduce((a, b) => a + b, 0);
    const top = [...fleet].sort((a, b) => b.weekFuelL.reduce((x, y) => x + y, 0) - a.weekFuelL.reduce((x, y) => x + y, 0))[0];
    return {
      text: `Fuel this week: ${total.toFixed(1)} L across ${fleet.length} vehicle${fleet.length > 1 ? 's' : ''}. Highest user: ${top.name}.`,
      card: {
        title: 'Fuel usage · this week',
        sub: `${fleet.length} vehicle${fleet.length > 1 ? 's' : ''} · Mon–Sun`,
        kpis: [
          { label: 'Fuel used', value: `${total.toFixed(1)} L` },
          { label: 'Daily avg', value: `${(total / 7).toFixed(1)} L` },
          { label: 'Top vehicle', value: top.registration },
        ],
        chart: { labels: WEEK_DAYS, values: fuel, unit: ' L' },
        path: '/api/reports/fleet?kind=fuel-week',
        filename: `4DS-fuel-week-${ymd(new Date())}.pdf`,
      },
    };
  }
  if (/distance|km|kilomet|mileage/.test(s)) {
    const km = WEEK_DAYS.map((_, d) => fleet.reduce((a, v) => a + v.weekKm[d], 0));
    const total = km.reduce((a, b) => a + b, 0);
    return {
      text: `Distance this week: ${total.toLocaleString('en-ZA')} km. Busiest day: ${WEEK_DAYS[km.indexOf(Math.max(...km))]}.`,
      card: {
        title: 'Distance · this week',
        sub: `${fleet.length} vehicle${fleet.length > 1 ? 's' : ''}`,
        kpis: [
          { label: 'Total', value: `${total.toLocaleString('en-ZA')} km` },
          { label: 'Per vehicle', value: `${Math.round(total / fleet.length)} km` },
          { label: 'Busiest', value: WEEK_DAYS[km.indexOf(Math.max(...km))] },
        ],
        chart: { labels: WEEK_DAYS, values: km, unit: ' km' },
        path: '/api/reports/fleet?kind=distance-week',
        filename: `4DS-distance-week-${ymd(new Date())}.pdf`,
      },
    };
  }
  if (/safe|score|driver|harsh|speeding|behaviour|behavior/.test(s)) {
    const ranked = [...fleet].sort((a, b) => b.safetyScore - a.safetyScore);
    const avg = Math.round(fleet.reduce((a, v) => a + v.safetyScore, 0) / fleet.length);
    return {
      text: `Average driver safety score is ${avg}/100. ${ranked[ranked.length - 1].driver} needs coaching (${ranked[ranked.length - 1].safetyScore}).`,
      card: {
        title: 'Driver safety scores',
        sub: 'Harsh braking, speeding and dashcam events · this week',
        kpis: [
          { label: 'Fleet average', value: `${avg}/100` },
          { label: 'Harsh braking', value: String(fleet.reduce((a, v) => a + v.harshBraking, 0)) },
          { label: 'Speeding', value: String(fleet.reduce((a, v) => a + v.speeding, 0)) },
        ],
        rows: ranked.slice(0, 6).map((v) => [v.driver, v.registration, `${v.safetyScore}/100`]),
        path: '/api/reports/fleet?kind=safety',
        filename: `4DS-safety-${ymd(new Date())}.pdf`,
      },
    };
  }
  if (/dashcam|camera|clip|alert|event|collision|distract/.test(s)) {
    const ids = new Set(fleet.map((v) => v.id));
    const ev = demoDashcamEvents().filter((e) => ids.has(e.vehicleId));
    return {
      text: `${ev.length} AI dashcam events in the last 24 hours, ${ev.filter((e) => e.severity === 'high').length} high severity.`,
      card: {
        title: 'AI dashcam events · 24 h',
        sub: 'Forward collision, distraction, tailgating, lane departure',
        kpis: [
          { label: 'Events', value: String(ev.length) },
          { label: 'High', value: String(ev.filter((e) => e.severity === 'high').length) },
          { label: 'Unreviewed', value: String(ev.filter((e) => !e.reviewed).length) },
        ],
        rows: ev.slice(0, 6).map((e) => [
          new Date(e.atIso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false }),
          dashcamEventLabel(e.type),
          DEMO_VEHICLES.find((v) => v.id === e.vehicleId)?.registration ?? '',
        ]),
        path: '/api/reports/fleet?kind=dashcam',
        filename: `4DS-dashcam-${ymd(new Date())}.pdf`,
      },
    };
  }
  if (/where|locat|position/.test(s)) {
    const v = veh ?? fleet[0];
    return {
      text: `${v.name} (${v.registration}) is ${v.speedKph > 3 ? `moving at ${v.speedKph} km/h` : 'parked'} near ${v.address}, updated ${v.updatedMinsAgo} min ago.`,
      card: {
        title: `${v.name} · live position`,
        sub: v.address,
        kpis: [
          { label: 'Speed', value: `${v.speedKph} km/h` },
          { label: 'Fuel', value: `${v.fuelPct}%` },
          { label: 'Driver', value: v.driver },
        ],
        path: `/api/reports/trip?vehicle=${v.id}&date=${ymd(new Date())}`,
        filename: `4DS-trip-${v.registration.replace(/\s+/g, '')}-${ymd(new Date())}.pdf`,
        mapUrl: mapsLink(v.lat, v.lng),
      },
    };
  }
  return {
    text: 'I can build reports from live fleet data. Try: “Trip report for Response 1 today”, “Fuel this week”, “Driver safety scores”, “Dashcam events”, or “Where is Patrol Alpha?”. Every report can be downloaded, emailed or sent to WhatsApp.',
  };
}

function ReportCardView({ card, toast }: { card: ReportCard; toast: (m: string) => void }) {
  const [mode, setMode] = useState<null | 'email' | 'whatsapp'>(null);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!mode) return;
    setBusy(true);
    try {
      const r = await fetch('/api/reports/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: mode, to, path: card.path, filename: card.filename, title: card.title }),
      });
      const j = (await r.json()) as { ok: boolean; to?: string; mode?: string };
      toast(j.ok ? `${mode === 'email' ? 'Emailed' : 'Sent on WhatsApp'} to ${j.to}${j.mode === 'demo' ? ' (demo)' : ''}` : 'Could not send report');
      if (j.ok) setMode(null);
    } catch {
      toast('Could not send report');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nx-report">
      <div className="nx-report__head">
        <div>
          <div className="nx-report__title">{card.title}</div>
          <div className="nx-card__sub">{card.sub}</div>
        </div>
        <span className="nx-chip nx-chip--info">
          <NxIcon name="doc" size={12} /> PDF
        </span>
      </div>
      <div className="nx-report__kpis">
        {card.kpis.map((k) => (
          <div key={k.label}>
            <span className="nx-card__sub">{k.label}</span>
            <b>{k.value}</b>
          </div>
        ))}
      </div>
      {card.chart || card.rows ? (
        <div className="nx-report__body">
          {card.chart ? <NxBars labels={card.chart.labels} values={card.chart.values} unit={card.chart.unit} format={(v) => `${Math.round(v)}`} /> : null}
          {card.rows ? (
            <table className="nx-table">
              <tbody>
                {card.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r[0]}</td>
                    <td>{r[1]}</td>
                    <td style={{ textAlign: 'right' }}>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      ) : null}
      <div className="nx-report__actions">
        <a className="btn btn-sm btn-primary" href={`${card.path}&download=1`} download={card.filename}>
          <NxIcon name="download" /> Download
        </a>
        <a className="btn btn-sm btn-secondary" href={card.path} target="_blank" rel="noreferrer">
          <NxIcon name="external" /> Open
        </a>
        <button type="button" className={`btn btn-sm btn-secondary${mode === 'email' ? ' is-on' : ''}`} onClick={() => setMode(mode === 'email' ? null : 'email')}>
          <NxIcon name="mail" /> Email
        </button>
        <button type="button" className={`btn btn-sm btn-secondary${mode === 'whatsapp' ? ' is-on' : ''}`} onClick={() => setMode(mode === 'whatsapp' ? null : 'whatsapp')}>
          <NxIcon name="whatsapp" /> WhatsApp
        </button>
        {card.mapUrl ? (
          <a className="btn btn-sm btn-ghost" href={card.mapUrl} target="_blank" rel="noreferrer">
            <NxIcon name="pin" /> Map
          </a>
        ) : null}
      </div>
      {mode ? (
        <form
          className="nx-report__send"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input
            autoFocus
            type={mode === 'email' ? 'email' : 'tel'}
            placeholder={mode === 'email' ? 'name@company.co.za (blank = my email)' : '+27 82 000 0000 (blank = my number)'}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send'}
          </button>
        </form>
      ) : null}
    </div>
  );
}

const CHIPS = ['Trip report for Response 1 today', 'Fuel this week', 'Driver safety scores', 'Dashcam events', 'Distance this week', 'Where is Patrol Alpha?'];
const CLIENT_CHIPS = ['Trip report for my car today', 'Trip report yesterday', 'Distance this week', 'Fuel this week', 'Where is my car?', 'Dashcam events'];

export function FleetAssistant({ scope = 'fleet' }: { scope?: 'fleet' | 'client' }) {
  const fleet = useMemo(() => (scope === 'client' ? DEMO_VEHICLES.filter((v) => v.registration === 'ND 123-456') : DEMO_VEHICLES), [scope]);
  const chips = scope === 'client' ? CLIENT_CHIPS : CHIPS;
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    {
      id: 0,
      role: 'ai',
      text:
        scope === 'client'
          ? 'Hi — I’m your 4DS assistant. Ask about your car’s trips, distance, fuel or alerts and I’ll build a report you can download, email or send to WhatsApp.'
          : 'Hi — I’m the 4DS fleet assistant. Ask for trip reports, fuel, distance, driver safety or dashcam events and I’ll build a report card you can download, email or send to WhatsApp.',
    },
  ]);
  const [q, setQ] = useState('');
  const [typing, setTyping] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const thread = useRef<HTMLDivElement>(null);
  const { show, node } = useNxToast();

  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing]);

  function ask(text: string) {
    const t = text.trim();
    if (!t) return;
    setQ('');
    setMsgs((m) => [...m, { id: Date.now(), role: 'user', text: t }]);
    setTyping(true);
    const query = scope === 'client' ? t.replace(/\bmy (car|vehicle)\b/i, fleet[0].registration) : t;
    window.setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m, { id: Date.now() + 1, role: 'ai', ...answer(query, fleet) }]);
    }, 650);
  }

  const totals = fleetWeekTotals();
  if (!mounted) return <div className="nx-ai" aria-busy />;
  return (
    <div className="nx-ai">
      <section className="nx-card nx-ai__chat">
        <div className="nx-ai__thread" ref={thread}>
          {msgs.map((m) => (
            <div key={m.id} className={`nx-ai__msg${m.role === 'user' ? ' nx-ai__msg--user' : ''}`}>
              {m.role === 'ai' ? (
                <span className="nx-ai__avatar" aria-hidden>
                  <NxIcon name="spark" />
                </span>
              ) : null}
              <div className="nx-ai__body">
                <div className="nx-ai__bubble">{m.text}</div>
                {m.card ? <ReportCardView card={m.card} toast={show} /> : null}
              </div>
            </div>
          ))}
          {typing ? (
            <div className="nx-ai__msg">
              <span className="nx-ai__avatar" aria-hidden>
                <NxIcon name="spark" />
              </span>
              <div className="nx-ai__bubble nx-typing" aria-label="Assistant is typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          ) : null}
        </div>
        <form
          className="nx-ai__compose"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <div className="nx-ai__chips">
            {chips.map((c) => (
              <button key={c} type="button" onClick={() => ask(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="nx-ai__compose-row">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask for a report…" aria-label="Ask the assistant" />
            <button type="submit" className="btn btn-primary" aria-label="Send">
              <NxIcon name="send" />
            </button>
          </div>
        </form>
      </section>
      <aside className="nx-ai__side">
        <section className="nx-card">
          <h2 className="nx-card__title">This week</h2>
          <p className="nx-card__sub">{scope === 'client' ? 'Your vehicle' : `${DEMO_VEHICLES.length} vehicles`}</p>
          <div className="nx-report__kpis nx-ai__kpis" suppressHydrationWarning>
            <div>
              <span className="nx-card__sub">Distance</span>
              <b>{(scope === 'client' ? fleet[0].weekKm.reduce((a, b) => a + b, 0) : totals.totalKm).toLocaleString('en-ZA')} km</b>
            </div>
            <div>
              <span className="nx-card__sub">Fuel</span>
              <b>{scope === 'client' ? fleet[0].weekFuelL.reduce((a, b) => a + b, 0).toFixed(1) : totals.totalFuel} L</b>
            </div>
            <div>
              <span className="nx-card__sub">Safety</span>
              <b>{scope === 'client' ? fleet[0].safetyScore : totals.avgScore}/100</b>
            </div>
          </div>
        </section>
        <section className="nx-card">
          <h2 className="nx-card__title">Delivery</h2>
          <p className="nx-card__sub">Reports are generated as branded PDFs. Email and WhatsApp go to your saved contact unless you type another.</p>
        </section>
      </aside>
      {node}
    </div>
  );
}

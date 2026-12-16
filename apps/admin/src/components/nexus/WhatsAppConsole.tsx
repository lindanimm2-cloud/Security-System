'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEMO_VEHICLES, dashcamEventLabel, type DashcamEventType } from '@/lib/nexus-demo/fleet';
import type { BotMessage } from '@/lib/messaging/types';
import { WhatsAppSimulator, type SimEntry, type SimHandle } from './WhatsAppSimulator';
import { NxIcon, fmtClock, useNxToast } from './ui';
import { useBrand } from './brand';

type ServerLog = {
  configured: boolean;
  phoneNumberId: string | null;
  signatureCheck: boolean;
  entries: { id: string; at: string; phone: string; direction: 'in' | 'out'; message: BotMessage; status?: string; error?: string }[];
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function summary(m: BotMessage) {
  switch (m.kind) {
    case 'text':
      return m.text.replace(/\*/g, '').split('\n')[0];
    case 'buttons':
      return `[buttons] ${m.text.replace(/\*/g, '').split('\n')[0]}`;
    case 'list':
      return `[list] ${m.text.split('\n')[0]}`;
    case 'image':
      return `[image] ${(m.caption ?? '').replace(/\*/g, '').split('\n')[0]}`;
    case 'video':
      return '[video] Event clip';
    case 'document':
      return `[pdf] ${m.filename}`;
    case 'location':
      return `[location] ${m.name}`;
  }
}

const EVENT_TYPES: DashcamEventType[] = ['forward-collision', 'harsh-braking', 'distraction', 'tailgating', 'panic-button'];

export function WhatsAppConsole() {
  const sim = useRef<SimHandle>(null);
  const brand = useBrand();
  const toast = useNxToast();
  const [log, setLog] = useState<SimEntry[]>([]);
  const [server, setServer] = useState<ServerLog | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [alertVehicle, setAlertVehicle] = useState('nx-rr1');
  const [alertType, setAlertType] = useState<DashcamEventType>('forward-collision');
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
    let alive = true;
    const load = () =>
      fetch('/api/whatsapp/log', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: ServerLog | null) => alive && j && setServer(j))
        .catch(() => undefined);
    void load();
    const t = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const onEntry = useCallback((e: SimEntry) => setLog((l) => [...l.slice(-199), e]), []);

  const typeAndSend = async (text: string) => {
    await wait(700);
    await sim.current?.send({ text });
  };

  const scenarios: { id: string; title: string; desc: string; run: () => Promise<void> }[] = [
    {
      id: 'where',
      title: 'Where is my vehicle?',
      desc: 'Address, speed, last update and a map pin — plus an indoor forklift on the floor plan.',
      run: async () => {
        await typeAndSend('Where is Response 1?');
        await wait(1600);
        await typeAndSend('Where is forklift 02?');
      },
    },
    {
      id: 'signin',
      title: 'Driver sign-in',
      desc: 'OTP check → pick vehicle → confirm at vehicle → pick duration → unlocked & scored.',
      run: async () => {
        await typeAndSend('Sign in');
        await wait(1200);
        const otp = sim.current?.session().otp;
        if (otp) await typeAndSend(otp);
        await wait(1400);
        await typeAndSend('1');
        await wait(1800);
        const s = sim.current?.session();
        const v = DEMO_VEHICLES.find((x) => x.id === s?.vehicleId);
        await sim.current?.send({ replyId: 'confirm-at-vehicle', location: v ? { lat: v.lat + 0.00008, lng: v.lng + 0.00005 } : undefined });
        await wait(1400);
        await sim.current?.send({ replyId: 'dur-shift', replyTitle: 'Full shift (12h)' });
      },
    },
    {
      id: 'dashcam',
      title: 'AI dashcam alert',
      desc: 'Proactive forward-collision warning with Show clip / Not now; clip plays inline.',
      run: async () => {
        await sim.current?.pushAlert('nx-rr1', 'forward-collision');
        await wait(1800);
        const last = sim.current?.entries().filter((e) => e.msg.kind === 'buttons').pop();
        const btn = last && last.msg.kind === 'buttons' ? last.msg.buttons[0] : null;
        if (btn) await sim.current?.send({ replyId: btn.id, replyTitle: btn.title });
      },
    },
    {
      id: 'report',
      title: 'Trip report PDF',
      desc: '“Trip report for Patrol Alpha today” → PDF attached; “email it to me” → confirmation.',
      run: async () => {
        await typeAndSend('Trip report for Patrol Alpha today');
        await wait(1800);
        await typeAndSend('Email it to me too');
      },
    },
    {
      id: 'sos',
      title: 'Client panic alert',
      desc: 'A client presses Panic in the portal — the control room and the client get WhatsApp confirmation.',
      run: async () => {
        await sim.current?.pushBot([
          {
            kind: 'text',
            text:
              '🚨 *Panic alert received*\nClient — Silver SUV (ND 123-456)\nClient Home (demo) · near Gateway Mall\nArmed response dispatched · ETA 6 min.\nReply *safe* with your PIN if this was a false alarm.',
            link: { url: 'https://www.google.com/maps?q=-29.7262,31.0646', label: 'Live location' },
          },
        ]);
      },
    },
    {
      id: 'wa-sos',
      title: 'SOS from WhatsApp',
      desc: '“SOS” → pick Panic / Medical / Fire → alert sent with a reference → share live location → “I’m safe”.',
      run: async () => {
        await typeAndSend('SOS');
        await wait(1500);
        await sim.current?.send({ replyId: 'sos:panic', replyTitle: 'Panic / armed response' });
        await wait(1800);
        await sim.current?.send({ location: { lat: -29.7262, lng: 31.0646 } });
      },
    },
  ];

  const runScenario = async (id: string) => {
    if (running) return;
    const sc = scenarios.find((s) => s.id === id);
    if (!sc) return;
    setRunning(id);
    try {
      await sc.run();
    } finally {
      setRunning(null);
    }
  };

  const webhookUrl = `${brand.portalDomain ? `https://${brand.portalDomain}` : origin}/api/whatsapp/webhook`;
  const merged = [
    ...log.map((e) => ({ id: e.id, at: e.at, dir: e.from === 'user' ? 'in' : 'out', text: summary(e.msg), src: 'Simulator' })),
    ...(server?.entries ?? []).map((e) => ({ id: `s${e.id}`, at: new Date(e.at).getTime(), dir: e.direction, text: summary(e.message), src: e.phone })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 80);

  return (
    <div className="nx">
      <header className="nx-head">
        <div>
          <h1>WhatsApp assistant</h1>
          <p>Customers and drivers track vehicles, sign in, receive AI alerts and reports — straight from WhatsApp.</p>
        </div>
        <div className="nx-head__actions">
          <span className={`nx-chip ${server?.configured ? 'nx-chip--ok' : 'nx-chip--warn'}`}>
            <span className="nx-dot" /> {server?.configured ? 'WhatsApp Cloud API connected' : 'Demo mode — not connected'}
          </span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => sim.current?.reset()}>
            <NxIcon name="refresh" /> Reset chat
          </button>
        </div>
      </header>

      <div className="nx-wa-layout">
        <div className="nx-wa-scenarios" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="nx-card">
            <div className="nx-card__head">
              <div>
                <h2 className="nx-card__title">Conversation flows</h2>
                <p className="nx-card__sub">Tap to play a flow, or type in the phone.</p>
              </div>
            </div>
            <div className="nx-list">
              {scenarios.map((s, i) => (
                <button key={s.id} type="button" className="nx-scenario" onClick={() => void runScenario(s.id)} disabled={Boolean(running)}>
                  <span className="nx-scenario__n">{running === s.id ? '…' : i + 1}</span>
                  <span>
                    <span className="nx-scenario__t">{s.title}</span>
                    <span className="nx-scenario__d" style={{ display: 'block' }}>
                      {s.desc}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="nx-card">
            <div className="nx-card__head">
              <div>
                <h2 className="nx-card__title">Push a proactive alert</h2>
                <p className="nx-card__sub">What owners receive when an AI dashcam flags an event.</p>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              <label className="nx-field">
                Vehicle
                <select value={alertVehicle} onChange={(e) => setAlertVehicle(e.target.value)}>
                  {DEMO_VEHICLES.filter((v) => v.hasDashcam).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.registration}
                    </option>
                  ))}
                </select>
              </label>
              <label className="nx-field">
                Event
                <select value={alertType} onChange={(e) => setAlertType(e.target.value as DashcamEventType)}>
                  {EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {dashcamEventLabel(t)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => void sim.current?.pushAlert(alertVehicle, alertType)}>
                <NxIcon name="bolt" /> Send alert to phone
              </button>
            </div>
          </section>
        </div>

        <WhatsAppSimulator ref={sim} email={brand.replyTo} displayName={brand.whatsappDisplayName} onEntry={onEntry} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
          <section className="nx-card">
            <div className="nx-card__head">
              <div>
                <h2 className="nx-card__title">Integration</h2>
                <p className="nx-card__sub">Meta WhatsApp Business Cloud API</p>
              </div>
              <span className={`nx-chip ${server?.signatureCheck ? 'nx-chip--ok' : ''}`}>
                <NxIcon name="shield" size={12} /> {server?.signatureCheck ? 'Signed webhooks' : 'Signature off'}
              </span>
            </div>
            <dl className="nx-kv">
              <dt>Webhook URL</dt>
              <dd>
                <span className="nx-code">{webhookUrl}</span>
              </dd>
              <dt>Phone number ID</dt>
              <dd>{server?.phoneNumberId ?? 'Set WHATSAPP_PHONE_NUMBER_ID'}</dd>
              <dt>Display name</dt>
              <dd>{brand.whatsappDisplayName}</dd>
              <dt>Report email</dt>
              <dd>{brand.replyTo}</dd>
              <dt>Alerts</dt>
              <dd>Dashcam AI · Panic · Alarm · Geofence</dd>
            </dl>
            <p className="nx-card__sub" style={{ marginTop: 12 }}>
              Env: <span className="nx-code">WHATSAPP_TOKEN</span> <span className="nx-code">WHATSAPP_PHONE_NUMBER_ID</span>{' '}
              <span className="nx-code">WHATSAPP_VERIFY_TOKEN</span> <span className="nx-code">WHATSAPP_APP_SECRET</span>{' '}
              <span className="nx-code">APP_PUBLIC_URL</span>
            </p>
          </section>

          <section className="nx-card">
            <div className="nx-card__head">
              <div>
                <h2 className="nx-card__title">Message log</h2>
                <p className="nx-card__sub">Simulator and live webhook traffic</p>
              </div>
              <span className="nx-chip">{merged.length}</span>
            </div>
            <div className="nx-log">
              {merged.length === 0 ? <div className="nx-empty">No messages yet.</div> : null}
              {merged.map((r) => (
                <div className="nx-log__row" key={r.id}>
                  <code>{fmtClock(new Date(r.at))}</code>
                  <span className={`nx-chip ${r.dir === 'in' ? 'nx-chip--info' : 'nx-chip--ok'}`} style={{ height: 20, padding: '0 6px' }}>
                    {r.dir === 'in' ? 'IN' : 'OUT'}
                  </span>
                  <span className="nx-log__text" title={r.text}>
                    {r.text}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      {toast.node}
    </div>
  );
}

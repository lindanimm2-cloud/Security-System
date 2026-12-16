'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { demoTelemetryFor } from '@/lib/demo-telemetry';

type BotMsg =
  | { id: string; role: 'user' | 'bot'; kind: 'text'; text: string }
  | { id: string; role: 'bot'; kind: 'actions'; text: string; actions: { id: string; label: string }[] }
  | { id: string; role: 'bot'; kind: 'clip'; text: string; title: string; meta: string };

type VehicleHint = { id: string; label: string; registration?: string; lat?: number; lng?: number; speed?: number };

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function TrackingBotChat({
  vehicles = [],
  userName = 'there',
}: {
  vehicles?: VehicleHint[];
  userName?: string;
}) {
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<BotMsg[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const primary = vehicles[0];

  const starter = useMemo<BotMsg[]>(
    () => [
      {
        id: 'welcome',
        role: 'bot',
        kind: 'text',
        text: `Hi ${userName} — I'm the 4DS Nexus assistant. Ask where a vehicle is, request a dashcam clip, or review alerts.`,
      },
      {
        id: 'alert-demo',
        role: 'bot',
        kind: 'actions',
        text: 'Alert: forward collision warning on your monitored vehicle. Would you like to see the dashcam clip?',
        actions: [
          { id: 'show-clip', label: 'Show clip' },
          { id: 'not-now', label: 'Not now' },
        ],
      },
    ],
    [userName],
  );

  useEffect(() => {
    setMsgs(starter);
  }, [starter]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs]);

  function push(...next: BotMsg[]) {
    setMsgs((prev) => [...prev, ...next]);
  }

  function replyWhere() {
    const v = primary;
    const t = demoTelemetryFor(v?.id || 'demo', v?.speed);
    const label = v?.label || 'your vehicle';
    const lat = v?.lat ?? -29.8587;
    const lng = v?.lng ?? 31.0218;
    push({
      id: uid(),
      role: 'bot',
      kind: 'text',
      text: `${label} is near ${lat.toFixed(5)}, ${lng.toFixed(5)} · ${t.speedKph} km/h.\nMaps: https://www.google.com/maps?q=${lat},${lng}`,
    });
  }

  function replyClip() {
    const label = primary?.label || 'Monitored vehicle';
    push({
      id: uid(),
      role: 'bot',
      kind: 'text',
      text: 'A clip usually takes a minute or two. It will come here.',
    });
    window.setTimeout(() => {
      push({
        id: uid(),
        role: 'bot',
        kind: 'clip',
        text: 'Dashcam clip ready',
        title: label,
        meta: 'Road camera · last 30 seconds · demo',
      });
    }, 1200);
  }

  function handleAction(actionId: string) {
    if (actionId === 'show-clip') {
      push({ id: uid(), role: 'user', kind: 'text', text: 'Show clip' });
      replyClip();
      return;
    }
    push({ id: uid(), role: 'user', kind: 'text', text: 'Not now' });
    push({
      id: uid(),
      role: 'bot',
      kind: 'text',
      text: 'Okay — the alert stays in Alerts if you need it later.',
    });
  }

  function send() {
    const text = input.trim();
    if (!text) return;
    setInput('');
    push({ id: uid(), role: 'user', kind: 'text', text });
    const lower = text.toLowerCase();
    if (lower.includes('where') || lower.includes('location') || lower.includes('find')) {
      replyWhere();
      return;
    }
    if (lower.includes('clip') || lower.includes('dashcam') || lower.includes('camera')) {
      replyClip();
      return;
    }
    if (lower.includes('fuel') || lower.includes('odo') || lower.includes('telemetry')) {
      const t = demoTelemetryFor(primary?.id || 'demo', primary?.speed);
      push({
        id: uid(),
        role: 'bot',
        kind: 'text',
        text: `Demo telemetry — fuel ${t.fuelPct}%, odo ${t.odoKm.toLocaleString()} km, ${t.engineHours.toLocaleString()} engine hrs, ${t.voltage} V, ${t.satellites} sats, heading ${t.headingDeg}°.`,
      });
      return;
    }
    push({
      id: uid(),
      role: 'bot',
      kind: 'text',
      text: 'Try “Where is my vehicle?”, “Send last 30 seconds from the road camera”, or “Show telemetry”.',
    });
  }

  return (
    <div className="wa-bot">
      <header className="wa-bot__header">
        <div className="wa-bot__avatar" aria-hidden>
          4DS
        </div>
        <div>
          <strong>4DS Nexus</strong>
          <p>Business account · tracking assistant</p>
        </div>
      </header>

      <div className="wa-bot__thread">
        {msgs.map((msg) => {
          if (msg.kind === 'actions') {
            return (
              <div key={msg.id} className="wa-bot__bubble wa-bot__bubble--bot">
                <p>{msg.text}</p>
                <div className="wa-bot__actions">
                  {msg.actions.map((a) => (
                    <button key={a.id} type="button" onClick={() => handleAction(a.id)}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          }
          if (msg.kind === 'clip') {
            return (
              <div key={msg.id} className="wa-bot__bubble wa-bot__bubble--bot wa-bot__clip">
                <div className="wa-bot__clip-thumb" aria-hidden>
                  ▶
                </div>
                <div>
                  <strong>{msg.title}</strong>
                  <p>{msg.meta}</p>
                </div>
              </div>
            );
          }
          return (
            <div
              key={msg.id}
              className={`wa-bot__bubble wa-bot__bubble--${msg.role}`}
            >
              <p>{msg.text}</p>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form
        className="wa-bot__composer"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message"
          aria-label="Message 4DS assistant"
        />
        <button type="submit" aria-label="Send">
          ➤
        </button>
      </form>
    </div>
  );
}

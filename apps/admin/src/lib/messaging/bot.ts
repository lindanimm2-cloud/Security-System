/**
 * 4DS WhatsApp assistant — conversation engine.
 * Pure + isomorphic: used by the Meta webhook (server) and the
 * control-room simulator (browser). Swap the demo fleet for live data by
 * replacing the lookups in `lib/nexus-demo/fleet`.
 */
import {
  DEMO_DRIVERS,
  DEMO_VEHICLES,
  dashcamEventLabel,
  demoTrips,
  findEquipment,
  findVehicle,
  haversineKm,
  mapsLink,
  vehicleStatusLine,
  type DashcamEventType,
  type DemoVehicle,
} from '@/lib/nexus-demo/fleet';
import type { BotContext, BotMessage, BotSession, InboundMessage } from './types';

export const DURATIONS = [
  { id: 'dur-1h', title: '1 hour', hours: 1 },
  { id: 'dur-4h', title: '4 hours', hours: 4 },
  { id: 'dur-shift', title: 'Full shift (12h)', hours: 12 },
  { id: 'dur-day', title: '1 day', hours: 24 },
];

export function newSession(phone: string, name = 'there'): BotSession {
  return { phone, name, stage: 'idle', updatedAt: Date.now() };
}

function fmtTime(d: Date) {
  return d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function fmtDate(d: Date) {
  return d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
}

function otpFor(phone: string, now: Date) {
  // Demo-deterministic 6-digit code; real deployments send via WhatsApp auth template / SMS.
  let h = 7;
  const s = `${phone}:${Math.floor(now.getTime() / 300000)}`;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 1000000;
  return String(h).padStart(6, '0');
}

function locationReply(v: DemoVehicle, ctx: BotContext): BotMessage[] {
  const updated = new Date(ctx.now.getTime() - v.updatedMinsAgo * 60000);
  return [
    {
      kind: 'text',
      text:
        `📍 *${v.name}* (${v.registration})\n` +
        `${v.address}\n` +
        `${v.speedKph > 0 ? `🚗 ${v.speedKph} km/h` : '🅿️ Parked'} · fuel ${v.fuelPct}%\n` +
        `🕒 Updated ${fmtTime(updated)} (${v.updatedMinsAgo} min ago)`,
      link: { url: mapsLink(v.lat, v.lng), label: 'Open in Maps' },
    },
    { kind: 'location', lat: v.lat, lng: v.lng, name: v.name, address: v.address },
  ];
}

function helpReply(name: string): BotMessage {
  return {
    kind: 'buttons',
    header: '4DS Assistant',
    text:
      `Hi ${name} 👋 I'm the 4DS assistant. Try:\n` +
      `• *Where is Response 1?*\n` +
      `• *Where is forklift 02?*\n` +
      `• *Trip report for Patrol Alpha today*\n` +
      `• *Sign in* to start driving a vehicle\n` +
      `• *SOS* for panic, medical or fire help`,
    buttons: [
      { id: 'quick-where', title: 'Where is Response 1' },
      { id: 'quick-signin', title: 'Sign in to drive' },
      { id: 'quick-report', title: 'Trip report' },
    ],
  };
}

export function tripReportUrl(ctx: BotContext, vehicleId: string, date: Date) {
  const d = date.toISOString().slice(0, 10);
  return `${ctx.baseUrl}/api/reports/trip?vehicle=${encodeURIComponent(vehicleId)}&date=${d}`;
}

export function reportFilename(v: DemoVehicle, date: Date) {
  return `4DS-trip-report-${v.registration.replace(/\s+/g, '')}-${date.toISOString().slice(0, 10)}.pdf`;
}

/** Proactive dashcam / alarm alert pushed by the platform. */
export function buildDashcamAlert(
  vehicleId: string,
  type: DashcamEventType,
  at: Date,
  alertId: string,
): BotMessage {
  const v = DEMO_VEHICLES.find((x) => x.id === vehicleId) ?? DEMO_VEHICLES[0];
  return {
    kind: 'buttons',
    header: '⚠️ AI dashcam alert',
    text:
      `*${dashcamEventLabel(type)}*\n` +
      `Vehicle: ${v.name} (${v.registration})\n` +
      `Driver: ${v.driver}\n` +
      `Time: ${fmtTime(at)} · ${v.address}\n` +
      `Speed at event: ${Math.max(38, v.speedKph)} km/h`,
    buttons: [
      { id: `clip:${alertId}`, title: 'Show clip' },
      { id: `dismiss:${alertId}`, title: 'Not now' },
    ],
  };
}

export function handleInbound(
  session: BotSession,
  msg: InboundMessage,
  ctx: BotContext,
): { session: BotSession; replies: BotMessage[] } {
  const s: BotSession = { ...session, updatedAt: ctx.now.getTime() };
  const raw = (msg.text ?? msg.replyTitle ?? '').trim();
  const text = raw.toLowerCase();
  const id = msg.replyId ?? '';
  const out: BotMessage[] = [];

  // ---- interactive replies ----
  if (id.startsWith('clip:')) {
    out.push({
      kind: 'video',
      url: `${ctx.baseUrl}/demo/dashcam/fcw-demo.mp4`,
      poster: `${ctx.baseUrl}/demo/dashcam/fcw-demo.jpg`,
      caption: '🎥 Event clip · 10 s before / 5 s after. Reply *flag* to escalate to the control room.',
    });
    s.pendingAlertId = undefined;
    return { session: s, replies: out };
  }
  if (id.startsWith('dismiss:')) {
    out.push({ kind: 'text', text: '👍 No problem. The clip is saved in Dashcam review for 30 days.' });
    s.pendingAlertId = undefined;
    return { session: s, replies: out };
  }
  if (id === 'quick-where') return handleInbound(s, { from: msg.from, text: 'Where is Response 1?' }, ctx);
  if (id === 'quick-signin') return handleInbound(s, { from: msg.from, text: 'sign in' }, ctx);
  if (id === 'quick-report') return handleInbound(s, { from: msg.from, text: 'trip report for Patrol Alpha today' }, ctx);
  if (id === 'confirm-at-vehicle' && s.stage === 'await-confirm') {
    s.stage = 'pick-duration';
    const dist = msg.location ? distanceToVehicleM(s.vehicleId, msg.location) : null;
    return {
      session: s,
      replies: [
        { kind: 'text', text: `📍 Location confirmed${dist != null ? ` — ${dist} m from the vehicle` : ''}.` },
        durationPrompt(),
      ],
    };
  }

  if (id.startsWith('sos:')) {
    const type = id.slice(4) as 'panic' | 'medical' | 'fire' | 'cancel';
    if (type === 'cancel') return { session: s, replies: [{ kind: 'text', text: 'OK — nothing was sent. Stay safe.' }] };
    const ref = `WA-${Math.abs(hash(`${s.phone}${ctx.now.getTime()}`)).toString(36).slice(0, 5).toUpperCase()}`;
    s.sos = { type, ref, at: ctx.now.getTime() };
    s.stage = 'sos-active';
    ctx.onEmergency?.({ phone: s.phone, type, location: msg.location });
    const label = type === 'panic' ? 'Panic' : type === 'medical' ? 'Medical' : 'Fire';
    return {
      session: s,
      replies: [
        {
          kind: 'text',
          text:
            `🚨 *${label} alert sent* · ref ${ref}
` +
            `The 4DS control room has your alert and is dispatching the nearest unit.
` +
            `📍 Tap 📎 → *Location* → *Share live location* so responders can find you.`,
        },
        {
          kind: 'buttons',
          text: 'Need anything else?',
          buttons: [
            { id: 'sos-call', title: 'Call me' },
            { id: 'sos-safe', title: "I'm safe — cancel" },
          ],
        },
      ],
    };
  }
  if (id === 'sos-call') {
    return { session: s, replies: [{ kind: 'text', text: '📞 A controller will call you within 60 seconds on this number.' }] };
  }
  if (id === 'sos-safe' || (s.stage === 'sos-active' && /^(i'?m )?safe|false alarm|cancel( alert)?$/.test(text))) {
    const ref = s.sos?.ref;
    return {
      session: { ...newSession(s.phone, s.name), driverId: s.driverId },
      replies: [{ kind: 'text', text: `✅ Alert ${ref ?? ''} cancelled. The controller will confirm your safety word on the call.`.replace('  ', ' ') }],
    };
  }
  if (s.stage === 'sos-active' && msg.location) {
    return {
      session: s,
      replies: [{ kind: 'text', text: `📍 Location received (±10 m). Responders on alert ${s.sos?.ref ?? ''} can see you live.` }],
    };
  }
  if (/\b(sos|panic|emergency|help me|hijack(ed|ing)?|intruder|armed response)\b/.test(text)) {
    return {
      session: s,
      replies: [
        {
          kind: 'list',
          header: '🚨 Emergency',
          text: 'What do you need? Your alert goes straight to the 4DS control room with your last known location.',
          button: 'Choose alert',
          rows: [
            { id: 'sos:panic', title: 'Panic / armed response', description: 'Intruder, hijacking, threat' },
            { id: 'sos:medical', title: 'Medical emergency', description: 'Ambulance + response unit' },
            { id: 'sos:fire', title: 'Fire', description: 'Fire services + response unit' },
            { id: 'sos:cancel', title: 'Cancel', description: "Don't send anything" },
          ],
        },
      ],
    };
  }
  if (/^flag\b|escalate/.test(text)) {
    const ref = `INC-${Math.abs(hash(`${s.phone}${ctx.now.getTime()}`)).toString().slice(0, 5)}`;
    return {
      session: s,
      replies: [{ kind: 'text', text: `🚩 Escalated to the control room as *${ref}*. A controller will review the clip and call the driver.` }],
    };
  }

  if (/^(cancel|stop|exit)$/.test(text)) {
    return { session: { ...newSession(s.phone, s.name) }, replies: [{ kind: 'text', text: 'Cancelled. Send *help* any time.' }] };
  }

  // ---- driver sign-in flow ----
  if (s.stage === 'otp') {
    const code = text.replace(/\D/g, '');
    if (code.length === 6 && code === s.otp) {
      const driver = DEMO_DRIVERS.find((d) => d.id === s.driverId) ?? DEMO_DRIVERS[0];
      s.stage = 'pick-vehicle';
      const vehicles = driver.vehicleIds.map((vid) => DEMO_VEHICLES.find((v) => v.id === vid)!).filter(Boolean);
      out.push({ kind: 'text', text: `✅ Verified. Welcome, ${driver.name}.` });
      out.push({
        kind: 'list',
        text:
          'Which vehicle are you taking? Reply with the number:\n' +
          vehicles.map((v, i) => `*${i + 1}.* ${v.name} — ${v.registration}`).join('\n'),
        button: 'Choose vehicle',
        rows: vehicles.map((v, i) => ({ id: `veh:${v.id}`, title: `${i + 1}. ${v.name}`, description: v.registration })),
      });
      return { session: s, replies: out };
    }
    s.otpTries = (s.otpTries ?? 0) + 1;
    if (s.otpTries >= 3) {
      return { session: newSession(s.phone, s.name), replies: [{ kind: 'text', text: '❌ Too many attempts. Send *sign in* to get a new code.' }] };
    }
    return { session: s, replies: [{ kind: 'text', text: `That code didn't match. ${3 - s.otpTries} attempt(s) left.` }] };
  }

  if (s.stage === 'pick-vehicle') {
    const driver = DEMO_DRIVERS.find((d) => d.id === s.driverId) ?? DEMO_DRIVERS[0];
    let vid: string | undefined;
    if (id.startsWith('veh:')) vid = id.slice(4);
    const n = Number.parseInt(text, 10);
    if (!vid && n >= 1 && n <= driver.vehicleIds.length) vid = driver.vehicleIds[n - 1];
    if (!vid) {
      const v = findVehicle(text);
      if (v && driver.vehicleIds.includes(v.id)) vid = v.id;
    }
    if (!vid) return { session: s, replies: [{ kind: 'text', text: `Please reply with a number from 1 to ${driver.vehicleIds.length}.` }] };
    const v = DEMO_VEHICLES.find((x) => x.id === vid)!;
    s.vehicleId = vid;
    s.stage = 'await-confirm';
    s.confirmToken = `${vid}.${Math.abs(hash(`${s.phone}${ctx.now.getTime()}`)).toString(36)}`;
    out.push({
      kind: 'text',
      text:
        `🚘 *${v.name}* (${v.registration})\n` +
        `Tap the link to confirm you're at the vehicle. We'll match your phone's location to the vehicle tracker.`,
      link: {
        url: `${ctx.baseUrl}/driver/confirm?t=${encodeURIComponent(s.confirmToken)}&v=${vid}&p=${encodeURIComponent(s.phone)}`,
        label: "Confirm I'm at the vehicle",
      },
    });
    return { session: s, replies: out };
  }

  if (s.stage === 'await-confirm') {
    if (msg.location || /confirmed|i'?m (here|at)/.test(text)) {
      s.stage = 'pick-duration';
      return { session: s, replies: [{ kind: 'text', text: '📍 Location matched — you are within 12 m of the vehicle.' }, durationPrompt()] };
    }
    return { session: s, replies: [{ kind: 'text', text: 'Waiting for location confirmation — tap the link above, or send *cancel*.' }] };
  }

  if (s.stage === 'pick-duration') {
    const dur = DURATIONS.find((d) => d.id === id || text.includes(d.title.toLowerCase()) || text === d.title.split(' ')[0]);
    if (!dur) return { session: s, replies: [durationPrompt()] };
    const v = DEMO_VEHICLES.find((x) => x.id === s.vehicleId) ?? DEMO_VEHICLES[0];
    const until = new Date(ctx.now.getTime() + dur.hours * 3600000);
    const done: BotMessage = {
      kind: 'text',
      text:
        `🔓 *Authenticated — vehicle unlocked.*\n` +
        `${v.name} (${v.registration}) is assigned to you until ${fmtTime(until)}${dur.hours >= 24 ? ` ${fmtDate(until)}` : ''}.\n` +
        `📊 Your trip is being scored. Drive safe!`,
    };
    return { session: { ...newSession(s.phone, s.name), driverId: s.driverId }, replies: [done] };
  }

  // ---- idle intents ----
  if (/^(hi|hello|hey|help|menu|start)\b/.test(text) || (!text && !id)) {
    return { session: s, replies: [helpReply(s.name)] };
  }

  if (/\b(sign ?in|log ?in|start (my )?shift|i want to drive|drive)\b/.test(text)) {
    const driver = DEMO_DRIVERS[0];
    s.driverId = driver.id;
    s.stage = 'otp';
    s.otp = otpFor(s.phone, ctx.now);
    s.otpTries = 0;
    ctx.onOtp?.(s.phone, s.otp);
    return {
      session: s,
      replies: [
        { kind: 'text', text: `🔐 To sign in, enter the 6-digit code we just sent to ${maskPhone(driver.phone)}.` },
        ...(ctx.revealOtp === false
          ? []
          : [{ kind: 'text', text: `*${s.otp}* is your 4DS verification code. It expires in 5 minutes. Do not share it.` } as BotMessage]),
      ],
    };
  }

  if (/(e-?mail|mail) (it|this|that|the report)|send (it )?to my (e-?mail|inbox)/.test(text)) {
    if (!s.lastReport) return { session: s, replies: [{ kind: 'text', text: 'Ask me for a trip report first, e.g. *Trip report for Response 1 today*.' }] };
    const to = ctx.email ?? 'your registered email';
    return {
      session: s,
      replies: [{ kind: 'text', text: `📧 Done — ${s.lastReport.filename} has been emailed to ${to}.` }],
    };
  }

  if (/(trip|driving|daily) report|report for/.test(text)) {
    const v = findVehicle(text.replace(/.*report( for)?/, '').replace(/today|yesterday|please/g, '')) ?? findVehicle(text);
    if (!v) {
      return {
        session: s,
        replies: [
          {
            kind: 'list',
            text: 'Which vehicle should I report on?',
            button: 'Pick vehicle',
            rows: DEMO_VEHICLES.slice(0, 6).map((x) => ({ id: `rep:${x.id}`, title: x.name, description: x.registration })),
          },
        ],
      };
    }
    return reportReply(s, v, text.includes('yesterday') ? new Date(ctx.now.getTime() - 86400000) : ctx.now, ctx);
  }
  if (id.startsWith('rep:')) {
    const v = DEMO_VEHICLES.find((x) => x.id === id.slice(4));
    if (v) return reportReply(s, v, ctx.now, ctx);
  }

  const whereMatch = text.match(/(?:where(?:'s| is)?|locate|find|location of|track)\s+(?:my\s+|the\s+)?(.+)/);
  if (whereMatch || findVehicle(text) || findEquipment(text)) {
    const q = whereMatch ? whereMatch[1] : text;
    const eq = findEquipment(q);
    if (eq && (!findVehicle(q) || /forklift|trailer|generator|pallet|container|radio/.test(q))) {
      if (eq.indoor) {
        return {
          session: s,
          replies: [
            {
              kind: 'image',
              url: `${ctx.baseUrl}/demo/floorplans/${eq.id}.png`,
              caption:
                `🏭 *${eq.name}* — ${eq.site}\n${eq.floor} · ${eq.zone}\n` +
                `Indoor accuracy ±${eq.accuracyM} m (BLE beacons) · seen ${eq.lastSeenMins} min ago · battery ${eq.battery}%`,
            },
          ],
        };
      }
      return {
        session: s,
        replies: [
          {
            kind: 'text',
            text: `📦 *${eq.name}* (${eq.type})\n${eq.site}\nBeacon accuracy ±${eq.accuracyM} m · seen ${eq.lastSeenMins} min ago · battery ${eq.battery}%`,
            link: { url: mapsLink(eq.lat, eq.lng), label: 'Open in Maps' },
          },
          { kind: 'location', lat: eq.lat, lng: eq.lng, name: eq.name, address: eq.site },
        ],
      };
    }
    const v = findVehicle(q) ?? (/^(my )?(car|vehicle|suv)\b/.test(q.trim()) ? DEMO_VEHICLES.find((x) => x.kind === 'client') ?? null : null);
    if (v) return { session: s, replies: locationReply(v, ctx) };
    return {
      session: s,
      replies: [
        {
          kind: 'list',
          text: `I couldn't find "${raw.replace(/^where is /i, '')}". Pick one of your vehicles:`,
          button: 'Vehicles',
          rows: DEMO_VEHICLES.slice(0, 8).map((x) => ({ id: `loc:${x.id}`, title: x.name, description: vehicleStatusLine(x) })),
        },
      ],
    };
  }
  if (id.startsWith('loc:')) {
    const v = DEMO_VEHICLES.find((x) => x.id === id.slice(4));
    if (v) return { session: s, replies: locationReply(v, ctx) };
  }

  return {
    session: s,
    replies: [{ kind: 'text', text: `Sorry, I didn't catch that. Send *help* to see what I can do.` }],
  };
}

function durationPrompt(): BotMessage {
  return {
    kind: 'list',
    text: '⏱️ How long will you be driving?',
    button: 'Pick duration',
    rows: DURATIONS.map((d) => ({ id: d.id, title: d.title })),
  };
}

function reportReply(s: BotSession, v: DemoVehicle, date: Date, ctx: BotContext) {
  const trips = demoTrips(v.id, date);
  const km = trips.reduce((a, t) => a + t.distanceKm, 0);
  const url = tripReportUrl(ctx, v.id, date);
  const filename = reportFilename(v, date);
  const next: BotSession = { ...s, lastReport: { vehicleId: v.id, url, filename } };
  return {
    session: next,
    replies: [
      {
        kind: 'document',
        url,
        filename,
        pages: 2,
        sizeKb: 46,
        caption: `📄 Trip report · ${v.name} · ${fmtDate(date)}\n${trips.length} trips · ${km.toFixed(1)} km · max ${Math.max(...trips.map((t) => t.maxSpeedKph))} km/h`,
      } as BotMessage,
      { kind: 'text', text: 'Want a copy by email? Reply *email it to me*.' } as BotMessage,
    ],
  };
}

function distanceToVehicleM(vehicleId: string | undefined, loc: { lat: number; lng: number }) {
  const v = DEMO_VEHICLES.find((x) => x.id === vehicleId);
  if (!v) return null;
  return Math.round(haversineKm(v, loc) * 1000);
}

function maskPhone(p: string) {
  return p.replace(/\d(?=\d{2})/g, (d, i) => (i < 4 ? d : '•'));
}

function hash(str: string) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) | 0;
  return h;
}

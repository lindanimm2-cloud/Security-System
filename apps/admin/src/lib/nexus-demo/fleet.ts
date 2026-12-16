/**
 * 4DS Nexus demo fleet — deterministic, generated data for the WhatsApp bot,
 * AI assistant, trip replay, dashcam review and fleet analytics.
 * All names and plates are fictional demo values.
 */
import { demoTelemetryFor, headingLabel } from '@/lib/demo-telemetry';
import { ROAD_ROUTES } from './road-routes';
import { bearing, routeForRegistration } from './places';

export type DemoVehicleKind = 'response' | 'patrol' | 'client' | 'escort';

export type DemoVehicle = {
  id: string;
  name: string;
  registration: string;
  kind: DemoVehicleKind;
  driver: string;
  lat: number;
  lng: number;
  address: string;
  speedKph: number;
  headingDeg: number;
  updatedMinsAgo: number;
  fuelPct: number;
  odoKm: number;
  /** km driven per day, Mon..Sun (this week) */
  weekKm: number[];
  /** litres per day this week */
  weekFuelL: number[];
  safetyScore: number;
  harshBraking: number;
  speeding: number;
  hasDashcam: boolean;
};

export type DemoEquipment = {
  id: string;
  name: string;
  type: 'trailer' | 'generator' | 'forklift' | 'pallet-jack' | 'container' | 'radio-kit';
  indoor: boolean;
  site: string;
  floor?: string;
  zone?: string;
  accuracyM: number;
  lat: number;
  lng: number;
  battery: number;
  lastSeenMins: number;
  /** floor-plan coordinates 0..100 for indoor assets */
  fx?: number;
  fy?: number;
};

export type DemoDriver = { id: string; name: string; phone: string; pin: string; vehicleIds: string[] };

export type DashcamEventType =
  | 'forward-collision'
  | 'harsh-braking'
  | 'distraction'
  | 'tailgating'
  | 'panic-button'
  | 'lane-departure';

export type DemoDashcamEvent = {
  id: string;
  vehicleId: string;
  type: DashcamEventType;
  severity: 'high' | 'medium' | 'low';
  atIso: string;
  speedKph: number;
  address: string;
  reviewed: boolean;
  clipUrl: string;
  posterUrl: string;
};

export type TripPoint = {
  t: number; // seconds from trip start
  lat: number;
  lng: number;
  speedKph: number;
  headingDeg: number;
  altitudeM: number;
  event?: string;
};

export type DemoTrip = {
  id: string;
  vehicleId: string;
  startIso: string;
  endIso: string;
  from: string;
  to: string;
  distanceKm: number;
  maxSpeedKph: number;
  avgSpeedKph: number;
  idleMins: number;
  score: number;
  points: TripPoint[];
};

const BASE_VEHICLES: Array<
  Pick<DemoVehicle, 'id' | 'name' | 'registration' | 'kind' | 'driver' | 'lat' | 'lng' | 'address' | 'hasDashcam'>
> = [
  { id: 'nx-rr1', name: 'Response 1', registration: 'ND 4DS-RR1', kind: 'response', driver: 'Officer T. Dube', lat: -29.7271, lng: 31.0705, address: 'Near Gateway Mall, Umhlanga Ridge', hasDashcam: true },
  { id: 'nx-rr2', name: 'Response 2', registration: 'ND 4DS-RR2', kind: 'response', driver: 'Officer S. Naidoo', lat: -29.8601, lng: 30.9934, address: 'Bulwer Rd, Glenwood', hasDashcam: true },
  { id: 'nx-pt1', name: 'Patrol Alpha', registration: 'ND 4DS-PT1', kind: 'patrol', driver: 'Officer L. Mkhize', lat: -29.8253, lng: 31.0129, address: 'Florida Rd precinct, Morningside', hasDashcam: true },
  { id: 'nx-pt2', name: 'Patrol Bravo', registration: 'ND 4DS-PT2', kind: 'patrol', driver: 'Officer K. Pillay', lat: -29.7838, lng: 30.8402, address: 'Kloof village', hasDashcam: false },
  { id: 'nx-es1', name: 'Escort VIP', registration: 'ND 4DS-VIP', kind: 'escort', driver: 'Officer M. Zulu', lat: -29.9712, lng: 30.9478, address: 'Prospecton, Isipingo', hasDashcam: true },
  { id: 'nx-cl1', name: 'Client — Silver SUV', registration: 'ND 123-456', kind: 'client', driver: 'Demo Client', lat: -29.7277, lng: 31.0664, address: 'Gateway Theatre of Shopping (demo)', hasDashcam: true },
  { id: 'nx-cl2', name: 'Client — White Bakkie', registration: 'ND 882-441', kind: 'client', driver: 'James Demo', lat: -29.7469, lng: 31.0567, address: 'La Lucia Mall (demo)', hasDashcam: false },
  { id: 'nx-cl3', name: 'Client — Family Hatch', registration: 'ND 556-902', kind: 'client', driver: 'Priya Demo', lat: -29.8497, lng: 31.0096, address: 'Musgrave Centre (demo)', hasDashcam: true },
];

function seeded(id: string, n: number) {
  let h = 2166136261;
  const s = `${id}:${n}`;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export const DEMO_VEHICLES: DemoVehicle[] = BASE_VEHICLES.map((v, idx) => {
  const t = demoTelemetryFor(v.id);
  const work = v.kind === 'client' ? 0.45 : 1;
  const weekKm = Array.from({ length: 7 }, (_, d) => Math.round((60 + seeded(v.id, d) * 180) * work * (d >= 5 ? 0.6 : 1)));
  const weekFuelL = weekKm.map((km, d) => Number(((km * (8.5 + seeded(v.id, d + 20) * 4)) / 100).toFixed(1)));
  const harshBraking = Math.round(seeded(v.id, 40) * 9);
  const speeding = Math.round(seeded(v.id, 41) * 7);
  return {
    ...v,
    speedKph: idx % 3 === 2 ? 0 : t.speedKph,
    headingDeg: t.headingDeg,
    updatedMinsAgo: 1 + Math.round(seeded(v.id, 9) * 4),
    fuelPct: t.fuelPct,
    odoKm: t.odoKm,
    weekKm,
    weekFuelL,
    harshBraking,
    speeding,
    safetyScore: Math.max(58, 100 - harshBraking * 3 - speeding * 2 - Math.round(seeded(v.id, 42) * 6)),
  };
});

export const DEMO_EQUIPMENT: DemoEquipment[] = [
  { id: 'eq-tr1', name: 'Trailer T-07', type: 'trailer', indoor: false, site: 'Pinetown depot', accuracyM: 4, lat: -29.8156, lng: 30.8564, battery: 82, lastSeenMins: 3 },
  { id: 'eq-gn1', name: 'Generator G-2', type: 'generator', indoor: false, site: 'Westville estate gate', accuracyM: 6, lat: -29.8391, lng: 30.9312, battery: 64, lastSeenMins: 8 },
  { id: 'eq-ct1', name: 'Guard container C-1', type: 'container', indoor: false, site: 'Gateway north lot', accuracyM: 5, lat: -29.7244, lng: 31.0661, battery: 91, lastSeenMins: 2 },
  { id: 'eq-fk1', name: 'Forklift 01', type: 'forklift', indoor: true, site: 'Cape Town Distribution', floor: 'Ground floor', zone: 'Cold store', accuracyM: 1.8, lat: -33.9249, lng: 18.4241, battery: 77, lastSeenMins: 1, fx: 22, fy: 64 },
  { id: 'eq-fk2', name: 'Forklift 02', type: 'forklift', indoor: true, site: 'Cape Town Distribution', floor: 'Ground floor', zone: 'Receiving bay', accuracyM: 2.6, lat: -33.9249, lng: 18.4241, battery: 58, lastSeenMins: 1, fx: 71, fy: 30 },
  { id: 'eq-pj1', name: 'Pallet jack A', type: 'pallet-jack', indoor: true, site: 'Cape Town Distribution', floor: 'Level 1 mezzanine', zone: 'Parts store', accuracyM: 2.1, lat: -33.9249, lng: 18.4241, battery: 49, lastSeenMins: 6, fx: 48, fy: 52 },
  { id: 'eq-rk1', name: 'Radio kit RK-4', type: 'radio-kit', indoor: true, site: 'Control room Durban', floor: 'Level 2', zone: 'Armoury', accuracyM: 1.2, lat: -29.8587, lng: 31.0218, battery: 95, lastSeenMins: 4, fx: 80, fy: 74 },
];

export const DEMO_DRIVERS: DemoDriver[] = [
  { id: 'dr-1', name: 'Officer T. Dube', phone: '+27 82 000 0101', pin: '4821', vehicleIds: ['nx-rr1', 'nx-rr2', 'nx-pt1'] },
  { id: 'dr-2', name: 'Officer M. Zulu', phone: '+27 82 000 0102', pin: '1937', vehicleIds: ['nx-es1', 'nx-pt2'] },
];

export const DEMO_CLIP_URL = '/demo/dashcam/fcw-demo.mp4';
export const DEMO_CLIP_POSTER = '/demo/dashcam/fcw-demo.jpg';

const EVENT_TYPES: DashcamEventType[] = [
  'forward-collision',
  'harsh-braking',
  'distraction',
  'tailgating',
  'lane-departure',
  'panic-button',
];

export function dashcamEventLabel(type: DashcamEventType): string {
  switch (type) {
    case 'forward-collision':
      return 'Forward collision warning';
    case 'harsh-braking':
      return 'Harsh braking';
    case 'distraction':
      return 'Driver distraction';
    case 'tailgating':
      return 'Tailgating';
    case 'lane-departure':
      return 'Lane departure';
    case 'panic-button':
      return 'Panic button pressed';
  }
}

export function demoDashcamEvents(now = new Date()): DemoDashcamEvent[] {
  const out: DemoDashcamEvent[] = [];
  DEMO_VEHICLES.filter((v) => v.hasDashcam).forEach((v, vi) => {
    for (let i = 0; i < 3; i += 1) {
      const type = EVENT_TYPES[(vi * 2 + i) % EVENT_TYPES.length];
      const minsAgo = Math.round(6 + seeded(v.id, 60 + i) * 60 * (i + 1) * 3);
      out.push({
        id: `dc-${v.id}-${i}`,
        vehicleId: v.id,
        type,
        severity: type === 'forward-collision' || type === 'panic-button' ? 'high' : type === 'lane-departure' ? 'low' : 'medium',
        atIso: new Date(now.getTime() - minsAgo * 60000).toISOString(),
        speedKph: Math.round(30 + seeded(v.id, 70 + i) * 70),
        address: v.address,
        reviewed: i === 2,
        clipUrl: DEMO_CLIP_URL,
        posterUrl: DEMO_CLIP_POSTER,
      });
    }
  });
  return out.sort((a, b) => b.atIso.localeCompare(a.atIso));
}

/** Trips for a day, following road-snapped geometry (see road-routes.ts). */
export function demoTrips(vehicleId: string, day = new Date()): DemoTrip[] {
  const v = DEMO_VEHICLES.find((x) => x.id === vehicleId) ?? DEMO_VEHICLES[0];
  const own = routeForRegistration(v.registration);
  const keys = Object.keys(ROAD_ROUTES);
  const pick = (k: number) => (k === 0 && own ? own : ROAD_ROUTES[keys[(Math.floor(seeded(v.id, 200 + k) * keys.length) + k) % keys.length]]);
  const trips: DemoTrip[] = [];
  for (let k = 0; k < 3; k += 1) {
    const route = pick(k);
    const start = new Date(day);
    start.setHours(7 + k * 4, Math.round(seeded(v.id, 80 + k) * 50), 0, 0);
    const raw = route.points;
    // resample to ~120 evenly-timed samples for a smooth scrubber
    const total = raw[raw.length - 1][2] || 1;
    const n = 120;
    const pts: TripPoint[] = [];
    let alt = 20 + seeded(v.id, 93 + k) * 60;
    let j = 1;
    for (let i = 0; i < n; i += 1) {
      const t = (i / (n - 1)) * total;
      while (j < raw.length - 1 && raw[j][2] < t) j += 1;
      const a = raw[j - 1];
      const b = raw[j];
      const f = b[2] > a[2] ? (t - a[2]) / (b[2] - a[2]) : 0;
      alt = Math.max(2, alt + Math.sin(i * 0.15 + k) * 2.4);
      const event = k === 0 && i === 51 ? 'Harsh braking' : k === 1 && i === 74 ? 'Speeding 92 km/h in 80 zone' : undefined;
      pts.push({
        t: Math.round(t),
        lat: a[0] + (b[0] - a[0]) * f,
        lng: a[1] + (b[1] - a[1]) * f,
        speedKph: event?.startsWith('Speeding') ? 92 : Math.round(a[3] * (0.85 + seeded(v.id, i + k * 300) * 0.25)),
        headingDeg: bearing({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }),
        altitudeM: Math.round(alt),
        event,
      });
    }
    const speeds = pts.map((p) => p.speedKph);
    const end = new Date(start.getTime() + total * 1000);
    trips.push({
      id: `trip-${v.id}-${k}`,
      vehicleId: v.id,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      from: route.from,
      to: route.to,
      distanceKm: Number((route.distanceM / 1000).toFixed(1)),
      maxSpeedKph: Math.max(...speeds),
      avgSpeedKph: Math.round(speeds.reduce((a2, b2) => a2 + b2, 0) / speeds.length),
      idleMins: Math.round(2 + seeded(v.id, 120 + k) * 9),
      score: Math.round(74 + seeded(v.id, 130 + k) * 24),
      points: pts,
    });
  }
  return trips;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function findVehicle(query: string): DemoVehicle | null {
  const q = query.trim().toLowerCase().replace(/[?.!]/g, '');
  if (!q) return null;
  return (
    DEMO_VEHICLES.find((v) => v.registration.toLowerCase().replace(/\s/g, '') === q.replace(/\s/g, '')) ??
    DEMO_VEHICLES.find((v) => q.includes(v.name.toLowerCase()) || v.name.toLowerCase().includes(q)) ??
    DEMO_VEHICLES.find((v) => q.includes(v.registration.toLowerCase()) || q.replace(/\s/g, '').includes(v.registration.toLowerCase().replace(/\s/g, ''))) ??
    DEMO_VEHICLES.find((v) => v.name.toLowerCase().split(/[\s—-]+/).some((w) => w.length > 3 && q.includes(w))) ??
    null
  );
}

export function findEquipment(query: string): DemoEquipment | null {
  const q = query.trim().toLowerCase();
  return (
    DEMO_EQUIPMENT.find((e) => q.includes(e.name.toLowerCase())) ??
    DEMO_EQUIPMENT.find((e) => e.name.toLowerCase().split(/\s+/).every((w) => q.includes(w.replace(/^0/, '')))) ??
    DEMO_EQUIPMENT.find((e) => q.includes(e.type.replace('-', ' '))) ??
    null
  );
}

export function vehicleStatusLine(v: DemoVehicle) {
  return `${v.speedKph > 0 ? `Moving ${v.speedKph} km/h ${headingLabel(v.headingDeg)}` : 'Parked'} · updated ${v.updatedMinsAgo} min ago`;
}

export function mapsLink(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function fleetWeekTotals() {
  const km = WEEK_DAYS.map((_, d) => DEMO_VEHICLES.reduce((s, v) => s + v.weekKm[d], 0));
  const fuel = WEEK_DAYS.map((_, d) => Number(DEMO_VEHICLES.reduce((s, v) => s + v.weekFuelL[d], 0).toFixed(1)));
  return {
    km,
    fuel,
    totalKm: km.reduce((a, b) => a + b, 0),
    totalFuel: Number(fuel.reduce((a, b) => a + b, 0).toFixed(1)),
    avgScore: Math.round(DEMO_VEHICLES.reduce((s, v) => s + v.safetyScore, 0) / DEMO_VEHICLES.length),
  };
}

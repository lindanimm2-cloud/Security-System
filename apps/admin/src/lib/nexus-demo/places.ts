/**
 * Privacy-safe demo geography: every client/property location is an alias
 * pinned to a public landmark, never a real residence.
 */
import { PUBLIC_PLACES, ROAD_ROUTES, type RoadRoute } from './road-routes';

export type HouseStatus = 'armed' | 'stay' | 'disarmed' | 'alarm' | 'panic' | 'offline';

export type DemoPropertyPlace = { alias: string; lat: number; lng: number; landmark: string };

/** Property id → alias + coordinates beside a public landmark. */
export const PROPERTY_PLACES: Record<string, DemoPropertyPlace> = {
  'demo-prop-1': { alias: 'Client Home (demo) · near Gateway Mall', landmark: PUBLIC_PLACES.gateway.name, lat: -29.7262, lng: 31.0646 },
  'demo-prop-2': { alias: 'Client Flat (demo) · near Cornubia Mall', landmark: PUBLIC_PLACES.cornubia.name, lat: -29.7108, lng: 31.0447 },
  'demo-prop-3': { alias: 'Warehouse (demo) · Prospecton industrial', landmark: PUBLIC_PLACES.isipingo.name, lat: -29.9701, lng: 30.9466 },
  'demo-prop-4': { alias: 'Retail site (demo) · Gateway Mall', landmark: PUBLIC_PLACES.gateway.name, lat: -29.7282, lng: 31.0676 },
  'demo-prop-5': { alias: 'Farmstead (demo) · near Hillcrest Corner', landmark: PUBLIC_PLACES.hillcrest.name, lat: -29.7794, lng: 30.7661 },
  'demo-prop-6': { alias: 'Clinic (demo) · near La Lucia Mall', landmark: PUBLIC_PLACES.lalucia.name, lat: -29.7458, lng: 31.0581 },
  'demo-prop-7': { alias: 'Guest house (demo) · near Florida Rd', landmark: PUBLIC_PLACES.florida.name, lat: -29.8261, lng: 31.0141 },
};

export const CLIENT_HOME_ALIAS = PROPERTY_PLACES['demo-prop-1'].alias;

export function houseStatusFrom(alarmStatus: string | null | undefined, opts: { panic?: boolean; offline?: boolean } = {}): HouseStatus {
  if (opts.panic) return 'panic';
  if (opts.offline) return 'offline';
  const s = String(alarmStatus ?? '').toUpperCase();
  if (/PANIC|DURESS|SOS/.test(s)) return 'panic';
  if (/TRIGGER|ALARM|ALERT|BREACH/.test(s)) return 'alarm';
  if (/STAY|NIGHT|PARTIAL|PERIMETER/.test(s)) return 'stay';
  if (/ARMED|AWAY/.test(s) && !/DIS/.test(s)) return 'armed';
  if (/OFFLINE|FAULT|LOST/.test(s)) return 'offline';
  return 'disarmed';
}

export const HOUSE_STATUS_META: Record<HouseStatus, { label: string; color: string }> = {
  armed: { label: 'Armed', color: '#22c55e' },
  stay: { label: 'Armed · stay', color: '#3b82f6' },
  disarmed: { label: 'Disarmed', color: '#9ca3af' },
  alarm: { label: 'Alarm', color: '#f59e0b' },
  panic: { label: 'Panic', color: '#ef4444' },
  offline: { label: 'Offline', color: '#52525b' },
};

/** Which road route each demo vehicle drives (by registration, spaces ignored). */
export const VEHICLE_ROUTE_BY_REG: Record<string, string> = {
  ND123456: 'client-tesla-am',
  ND882441: 'client-audi',
  ND4DSRR1: 'rr1-umhlanga',
  ND4DSRR2: 'rr2-glenwood',
  ND4DSPT1: 'pt1-morningside',
  ND4DSPT2: 'pt2-kloof',
  ND4DSVIP: 'es1-south',
};

export function routeForRegistration(reg?: string | null): RoadRoute | null {
  if (!reg) return null;
  const key = VEHICLE_ROUTE_BY_REG[reg.replace(/[\s-]/g, '').toUpperCase()];
  return key ? ROAD_ROUTES[key] ?? null : null;
}

export function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

/**
 * Position along a route at `progress` (0..1, loops), interpolated on road
 * geometry. Returns the travelled trail too.
 */
export function positionOnRoute(route: RoadRoute, progress: number) {
  const pts = route.points;
  const total = pts[pts.length - 1][2] || 1;
  const t = (((progress % 1) + 1) % 1) * total;
  let i = 1;
  while (i < pts.length - 1 && pts[i][2] < t) i += 1;
  const a = pts[i - 1];
  const b = pts[i];
  const f = b[2] > a[2] ? (t - a[2]) / (b[2] - a[2]) : 0;
  const lat = a[0] + (b[0] - a[0]) * f;
  const lng = a[1] + (b[1] - a[1]) * f;
  const trail = pts.slice(0, i).map((p) => [p[0], p[1]] as [number, number]);
  trail.push([lat, lng]);
  return {
    lat,
    lng,
    speedKph: Math.round(a[3]),
    headingDeg: bearing({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }),
    trail,
    full: pts.map((p) => [p[0], p[1]] as [number, number]),
  };
}

/** Deterministic, slowly-advancing progress so demo vehicles move along roads in real time. */
export function liveProgress(route: RoadRoute, seed = 0, now = Date.now()) {
  const loopS = Math.max(route.durationS * 1.6, 600);
  return ((now / 1000 + seed * 137) % loopS) / loopS;
}

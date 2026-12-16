import L from 'leaflet';
import type { ClientType, IncidentCategory, OfficerType, PropertyType, VehicleType } from './map-types';

/**
 * 4DS map marker family — one design for every marker on the portal and
 * control-room maps: a dark rounded-square tile, a crisp outline glyph, and
 * status shown as a coloured ring / glow / pulse / small badge (never a solid blob).
 * Clusters use the same tile with a count and the dominant status ring.
 */

export type MarkerTone = 'panic' | 'alarm' | 'fire' | 'medical' | 'warn' | 'ok' | 'info' | 'violet' | 'neutral' | 'offline';

export const TONE_COLOR: Record<MarkerTone, string> = {
  panic: '#ef4444',
  alarm: '#f59e0b',
  fire: '#f97316',
  medical: '#38bdf8',
  warn: '#eab308',
  ok: '#22c55e',
  info: '#3b82f6',
  violet: '#a78bfa',
  neutral: '#a1a1aa',
  offline: '#52525b',
};

/** Higher wins when a cluster mixes markers. */
const TONE_RANK: Record<MarkerTone, number> = {
  panic: 9,
  fire: 8,
  alarm: 7,
  medical: 6,
  warn: 5,
  violet: 4,
  info: 3,
  ok: 2,
  neutral: 1,
  offline: 0,
};

export function dominantTone(tones: (MarkerTone | undefined)[]): MarkerTone {
  let best: MarkerTone = 'neutral';
  for (const t of tones) if (t && TONE_RANK[t] > TONE_RANK[best]) best = t;
  return best;
}

const P = (d: string) => d; // readability helper for path strings

/** Outline glyphs (24×24, stroke = currentColor). */
export const GLYPH = {
  user: P('<circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/>'),
  child: P('<circle cx="12" cy="9" r="3"/><path d="M17 20a5 5 0 0 0-10 0"/>'),
  star: P('<path d="M12 2.8l2.9 5.9 6.4.9-4.6 4.5 1.1 6.4L12 17.5l-5.8 3 1.1-6.4-4.6-4.5 6.4-.9z"/>'),
  medical: P('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  shield: P('<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/>'),
  shieldCheck: P('<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>'),
  eye: P('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  paw: P('<circle cx="11" cy="4.5" r="1.8"/><circle cx="17.5" cy="8" r="1.8"/><circle cx="19.5" cy="15" r="1.8"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.8 1C6.5 17.5 6 17.4 4.5 16.8A3.5 3.5 0 0 1 5.5 10z"/>'),
  award: P('<circle cx="12" cy="8" r="6"/><path d="M15.5 12.9 17 22l-5-3-5 3 1.5-9.1"/>'),
  car: P('<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>'),
  bike: P('<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/><circle cx="15" cy="5" r="1"/>'),
  ambulance: P('<path d="M10 10H6M8 8v4"/><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.3a1 1 0 0 0-.7-.9l-1.9-.7a1 1 0 0 1-.6-.5l-1.5-3A1 1 0 0 0 16.4 8H14"/><path d="M9 18h6"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>'),
  truck: P('<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>'),
  house: P('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>'),
  bell: P('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
  bellOff: P('<path d="M8.7 3A6 6 0 0 1 18 8a21 21 0 0 0 .6 5M17 17H3s3-2 3-9a4.7 4.7 0 0 1 .3-1.7"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/><path d="m2 2 20 20"/>'),
  video: P('<path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>'),
  building: P('<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M9 21.5v-4h6v4M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01"/>'),
  alert: P('<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4M12 17h.01"/>'),
  siren: P('<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1-1v-1a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1a1 1 0 0 0 1 1z"/><path d="M21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.9 4.9l.7.7"/>'),
  flame: P('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
  lock: P('<rect x="3.5" y="11" width="17" height="10.5" rx="2"/><path d="M7.5 11V7a4.5 4.5 0 0 1 9 0v4"/>'),
  users: P('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
  heart: P('<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>'),
  help: P('<circle cx="12" cy="12" r="9.5"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>'),
  beacon: P('<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5M19.1 4.9C23 8.8 23 15.1 19.1 19"/>'),
  box: P('<path d="M11 21.7a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7z"/><path d="M12 22V12M3.3 7 12 12l8.7-5"/>'),
} as const;

export type GlyphName = keyof typeof GLYPH;

function escapeAttr(value: string) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export type TileOptions = {
  glyph: GlyphName;
  tone?: MarkerTone;
  /** pulse: soft for alarms, strong for panic */
  pulse?: 'soft' | 'strong' | false;
  badge?: string | number | null;
  label?: string | null;
  /** second label line, tinted with the status colour */
  sub?: string | null;
  selected?: boolean;
  /** degrees; draws a small heading notch around the tile */
  heading?: number | null;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  kind?: string;
};

const SIZE_PX = { sm: 30, md: 36, lg: 42 } as const;

/** HTML for one marker tile (also used by legends and React previews). */
export function tileHtml(o: TileOptions) {
  const tone = o.tone ?? 'neutral';
  const size = SIZE_PX[o.size ?? 'md'];
  const pulse = o.pulse ? `<span class="mt__pulse mt__pulse--${o.pulse}"></span>` : '';
  const heading =
    o.heading != null && Number.isFinite(o.heading)
      ? `<span class="mt__heading" style="transform:rotate(${Math.round(o.heading)}deg)"><i></i></span>`
      : '';
  const inner = o.photoUrl
    ? `<img class="mt__photo" src="${escapeAttr(o.photoUrl)}" alt="" />`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[o.glyph]}</svg>`;
  const badge = o.badge != null && o.badge !== '' ? `<span class="mt__badge">${escapeAttr(String(o.badge))}</span>` : '';
  const label = o.label
    ? `<span class="mt__label"><b>${escapeAttr(o.label)}</b>${o.sub ? `<i>${escapeAttr(o.sub)}</i>` : ''}</span>`
    : '';
  return (
    `<div class="mt mt--${tone}${o.selected ? ' is-selected' : ''}${o.kind ? ` mt-k--${o.kind}` : ''}" style="--mt-c:${TONE_COLOR[tone]};--mt-s:${size}px">` +
    `${pulse}${heading}<span class="mt__tile">${inner}</span>${badge}${label}</div>`
  );
}

/** Leaflet icon for a tile. The hit area is the tile (+ label), never a big transparent box. */
export function tileIcon(o: TileOptions) {
  const size = SIZE_PX[o.size ?? 'md'];
  const box = size + 16;
  const icon = L.divIcon({
    className: 'mt-wrap',
    html: tileHtml(o),
    iconSize: [box, box],
    iconAnchor: [box / 2, box / 2],
    popupAnchor: [0, -size / 2 - 4],
    tooltipAnchor: [0, -size / 2 - 4],
  });
  (icon.options as { mtTone?: MarkerTone }).mtTone = o.tone ?? 'neutral';
  return icon;
}

// ---------------------------------------------------------------- mappings

type Spec = { glyph: GlyphName; tone: MarkerTone; pulse?: 'soft' | 'strong'; size?: 'sm' | 'md' | 'lg' };

const CLIENT: Record<ClientType, Spec> = {
  STANDARD: { glyph: 'user', tone: 'info' },
  FAMILY_MEMBER: { glyph: 'user', tone: 'violet' },
  CHILD: { glyph: 'child', tone: 'violet' },
  ELDERLY: { glyph: 'user', tone: 'info' },
  VIP: { glyph: 'star', tone: 'warn' },
  MEDICAL: { glyph: 'medical', tone: 'medical' },
};

const OFFICER: Record<OfficerType, Spec> = {
  ARMED_RESPONSE: { glyph: 'shield', tone: 'ok' },
  UNDERCOVER: { glyph: 'eye', tone: 'violet' },
  K9: { glyph: 'paw', tone: 'ok' },
  SUPERVISOR: { glyph: 'award', tone: 'info' },
  TACTICAL: { glyph: 'shieldCheck', tone: 'ok' },
  MEDICAL: { glyph: 'medical', tone: 'medical' },
  OFF_DUTY: { glyph: 'user', tone: 'offline' },
};

const OFFICER_ALIAS: Record<string, OfficerType> = {
  PATROL: 'ARMED_RESPONSE',
  MOTORCYCLE: 'TACTICAL',
  TOW: 'ARMED_RESPONSE',
  CLIENT: 'ARMED_RESPONSE',
  STOLEN: 'UNDERCOVER',
};

const VEHICLE: Record<VehicleType, Spec> = {
  CLIENT: { glyph: 'car', tone: 'info' },
  STOLEN: { glyph: 'car', tone: 'panic', pulse: 'strong' },
  ARMED_RESPONSE: { glyph: 'car', tone: 'ok' },
  UNDERCOVER: { glyph: 'car', tone: 'violet' },
  PATROL: { glyph: 'car', tone: 'ok' },
  MOTORCYCLE: { glyph: 'bike', tone: 'ok' },
  MEDICAL: { glyph: 'ambulance', tone: 'medical' },
  TOW: { glyph: 'truck', tone: 'neutral' },
};

const PROPERTY: Record<PropertyType, Spec> = {
  REGISTERED_HOME: { glyph: 'house', tone: 'neutral' },
  ALARM_ACTIVE: { glyph: 'bell', tone: 'alarm', pulse: 'soft' },
  CCTV: { glyph: 'video', tone: 'info' },
  PANIC_EVENT: { glyph: 'siren', tone: 'panic', pulse: 'strong' },
  GUARDED_ESTATE: { glyph: 'building', tone: 'neutral' },
};

const PROPERTY_ALIAS: Record<string, PropertyType> = {
  HOUSE: 'REGISTERED_HOME',
  HOME: 'REGISTERED_HOME',
  APARTMENT: 'REGISTERED_HOME',
  FLAT: 'REGISTERED_HOME',
  ALARM_OK: 'REGISTERED_HOME',
  ALARM_STAY: 'REGISTERED_HOME',
  ALARM_TRIGGERED: 'ALARM_ACTIVE',
  WAREHOUSE: 'GUARDED_ESTATE',
  MALL: 'GUARDED_ESTATE',
  ESTATE: 'GUARDED_ESTATE',
  CAMERA: 'CCTV',
  PANIC: 'PANIC_EVENT',
};

const INCIDENT: Record<IncidentCategory, Spec> = {
  PANIC: { glyph: 'siren', tone: 'panic', pulse: 'strong', size: 'lg' },
  SILENT_PANIC: { glyph: 'bellOff', tone: 'panic', pulse: 'soft' },
  THEFT_RECOVERY: { glyph: 'car', tone: 'panic', pulse: 'strong' },
  MEDICAL: { glyph: 'medical', tone: 'medical', pulse: 'soft' },
  FIRE: { glyph: 'flame', tone: 'fire', pulse: 'soft' },
  INTRUSION: { glyph: 'lock', tone: 'alarm', pulse: 'soft' },
  ESCORT: { glyph: 'users', tone: 'info' },
  WELLNESS: { glyph: 'heart', tone: 'info' },
  SUSPICIOUS: { glyph: 'help', tone: 'warn' },
  COMMUNITY: { glyph: 'users', tone: 'neutral' },
};

export function clientIcon(type: ClientType | string, opts: { label?: string; selected?: boolean } = {}) {
  const s = CLIENT[type as ClientType] ?? CLIENT.STANDARD;
  return tileIcon({ ...s, size: 'sm', kind: 'client', ...opts });
}

export function officerIcon(type: OfficerType | string, avatarUrl?: string | null) {
  const t = (type in OFFICER ? type : OFFICER_ALIAS[type] ?? 'ARMED_RESPONSE') as OfficerType;
  return tileIcon({ ...OFFICER[t], photoUrl: avatarUrl ?? null, kind: 'officer' });
}

export function vehicleIcon(type: VehicleType | string, opts: { heading?: number | null; label?: string; selected?: boolean } = {}) {
  const s = VEHICLE[type as VehicleType] ?? VEHICLE.CLIENT;
  return tileIcon({ ...s, kind: 'vehicle', ...opts });
}

export function fleetIcon(vehicleType: string, crewCount: number) {
  const glyph: GlyphName =
    vehicleType === 'MOTORCYCLE' ? 'bike' : vehicleType === 'MEDICAL' ? 'ambulance' : vehicleType === 'FIRE_TRUCK' ? 'flame' : 'car';
  const tone: MarkerTone = vehicleType === 'MEDICAL' ? 'medical' : vehicleType === 'FIRE_TRUCK' ? 'fire' : 'ok';
  return tileIcon({ glyph, tone, badge: crewCount > 1 ? crewCount : null, kind: 'fleet' });
}

export function propertyIcon(type: PropertyType | string) {
  const t = (type in PROPERTY ? type : PROPERTY_ALIAS[String(type)] ?? 'REGISTERED_HOME') as PropertyType;
  return tileIcon({ ...PROPERTY[t], kind: 'property' });
}

export function incidentIcon(category: IncidentCategory | string, opts: { selected?: boolean; label?: string } = {}) {
  const s = INCIDENT[category as IncidentCategory] ?? INCIDENT.SUSPICIOUS;
  return tileIcon({ ...s, kind: 'incident', ...opts });
}

export function cameraIcon(opts: { online?: boolean; label?: string } = {}) {
  return tileIcon({ glyph: 'video', tone: opts.online === false ? 'offline' : 'info', kind: 'camera', label: opts.label });
}

export function beaconIcon(opts: { indoor?: boolean; lowBattery?: boolean; label?: string } = {}) {
  return tileIcon({ glyph: opts.indoor ? 'box' : 'beacon', tone: opts.lowBattery ? 'warn' : 'ok', size: 'sm', kind: 'beacon', label: opts.label });
}

/** Cluster tile: count + ring in the most urgent status among its children. */
export function clusterCountIcon(count: number, tone: MarkerTone = 'neutral') {
  const size = count >= 25 ? 46 : count >= 8 ? 42 : 38;
  const strong = tone === 'panic';
  return L.divIcon({
    className: 'mt-wrap mt-wrap--cluster',
    html:
      `<div class="mt mt--${tone} mt--cluster" style="--mt-c:${TONE_COLOR[tone]};--mt-s:${size}px">` +
      `${strong ? '<span class="mt__pulse mt__pulse--strong"></span>' : ''}<span class="mt__tile"><b>${count}</b></span></div>`,
    iconSize: [size + 16, size + 16],
    iconAnchor: [(size + 16) / 2, (size + 16) / 2],
  });
}

/** Wrap existing tile HTML in a selected state. */
export function selectedRingIcon(baseHtml: string, className: string, size = 38) {
  return L.divIcon({
    className: `mt-wrap ${className}`,
    html: baseHtml.replace('class="mt ', 'class="mt is-selected '),
    iconSize: [size + 16, size + 16],
    iconAnchor: [(size + 16) / 2, (size + 16) / 2],
  });
}

/** @deprecated Legacy LiveMap exports */
export const userIcon = clientIcon('STANDARD');
/** @deprecated Legacy LiveMap exports */
export const officerIconLegacy = officerIcon('ARMED_RESPONSE');

/** Legacy LiveMap — maps incident type string to icon */
export function legacyIncidentIcon(type: string) {
  if (type === 'PANIC') return incidentIcon('PANIC');
  if (type === 'THEFT') return incidentIcon('THEFT_RECOVERY');
  if (type === 'MEDICAL') return incidentIcon('MEDICAL');
  if (type === 'FIRE') return incidentIcon('FIRE');
  return incidentIcon('SUSPICIOUS');
}

/** Legend entries shared by both maps. */
export const MARKER_LEGEND: { label: string; glyph: GlyphName; tone: MarkerTone }[] = [
  { label: 'Panic', glyph: 'siren', tone: 'panic' },
  { label: 'Alarm', glyph: 'bell', tone: 'alarm' },
  { label: 'Fire', glyph: 'flame', tone: 'fire' },
  { label: 'Medical', glyph: 'medical', tone: 'medical' },
  { label: 'Response unit', glyph: 'shield', tone: 'ok' },
  { label: 'Vehicle', glyph: 'car', tone: 'info' },
  { label: 'Camera', glyph: 'video', tone: 'info' },
  { label: 'Beacon', glyph: 'beacon', tone: 'ok' },
];

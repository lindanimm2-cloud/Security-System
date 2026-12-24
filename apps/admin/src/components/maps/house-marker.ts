import type L from 'leaflet';
import { HOUSE_STATUS_META, type HouseStatus } from '@/lib/nexus-demo/places';
import { tileIcon, type MarkerTone } from './map-icons';

const TONE: Record<HouseStatus, MarkerTone> = {
  armed: 'ok',
  stay: 'info',
  disarmed: 'neutral',
  alarm: 'alarm',
  panic: 'panic',
  offline: 'offline',
};

/**
 * Status-driven house tile (same family as every other marker):
 * armed green, stay blue, disarmed grey, alarm amber pulse, panic red strong pulse,
 * offline dim + "!" badge.
 */
export function houseMarkerIcon({
  status,
  label,
  selected = false,
  showLabel = true,
  atHome,
}: {
  status: HouseStatus;
  label: string;
  selected?: boolean;
  showLabel?: boolean;
  /** Vehicles / people currently at home, listed inside the Home label instead of as separate pins. */
  atHome?: { vehicles: string[]; people: string[] };
}): L.DivIcon {
  const icon = tileIcon({
    glyph: 'house',
    tone: TONE[status],
    pulse: status === 'panic' ? 'strong' : status === 'alarm' ? 'soft' : false,
    badge: status === 'offline' ? '!' : null,
    label: showLabel ? label : null,
    sub: showLabel ? HOUSE_STATUS_META[status].label : null,
    selected,
    kind: 'house',
  });
  if (!showLabel || !atHome || (!atHome.vehicles.length && !atHome.people.length)) return icon;
  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
  const line = (names: string[], cls: string) =>
    names.length ? `<span class="mt__athome ${cls}">${names.map(esc).join(' · ')}</span>` : '';
  const extra = `<span class="mt__athome-wrap">${line(atHome.vehicles, 'mt__athome--vehicle')}${line(atHome.people, 'mt__athome--person')}</span>`;
  const opts = icon.options as L.DivIconOptions;
  opts.html = String(opts.html).replace('</span></div>', `${extra}</span></div>`);
  opts.className = 'mt-wrap mt-wrap--athome';
  return icon;
}

export const houseTone = (s: HouseStatus) => TONE[s];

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
}: {
  status: HouseStatus;
  label: string;
  selected?: boolean;
  showLabel?: boolean;
}): L.DivIcon {
  return tileIcon({
    glyph: 'house',
    tone: TONE[status],
    pulse: status === 'panic' ? 'strong' : status === 'alarm' ? 'soft' : false,
    badge: status === 'offline' ? '!' : null,
    label: showLabel ? label : null,
    sub: showLabel ? HOUSE_STATUS_META[status].label : null,
    selected,
    kind: 'house',
  });
}

export const houseTone = (s: HouseStatus) => TONE[s];

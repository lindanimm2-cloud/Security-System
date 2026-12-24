import type { FamilyMapMember, FamilyMapZone } from '@/components/portal/FamilyTrackingMap';

/** Shared Family Tracking data shaping (used by /portal/location and the Home / Live map). */
export type FamilyApiMember = {
  id: string;
  name: string;
  nickname?: string | null;
  relationship?: string | null;
  trackingEnabled: boolean;
  lastLocationAt: string | null;
};
export type SafeZoneApi = { id: string; name: string; lat: string; lng: string; radiusM: number };

export const FAMILY_HOME = { lat: -29.7262, lng: 31.0646 };

/**
 * Demo positions for family members around the alias home.
 * Index 0 is the account holder, placed at Home (folded into the Home pin label on the Home map).
 * The others are spread ~1–1.4 km out so pins and safe zones don't crowd each other.
 */
const OFFSETS = [
  { dLat: 0, dLng: 0 },
  { dLat: -0.006, dLng: -0.009 },
  { dLat: 0.009, dLng: -0.0075 },
  { dLat: -0.0125, dLng: 0.001 },
];

/** Within this distance of Home a person or vehicle counts as "at home". */
export const AT_HOME_RADIUS_M = 180;

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isAtHome(p: { lat: number; lng: number }, home: { lat: number; lng: number } = FAMILY_HOME) {
  return distanceM(p, home) <= AT_HOME_RADIUS_M;
}

export function familyMapMembers(
  members: FamilyApiMember[],
  me: { lat: number; lng: number } = FAMILY_HOME,
): (FamilyMapMember & { lastLocationAt: string | null; relationship?: string | null; idx: number })[] {
  return [
    { id: 'me', name: 'You', lat: me.lat, lng: me.lng, tracking: true, me: true, lastLocationAt: null, idx: -1 },
    ...members.map((m, idx) => {
      const o = OFFSETS[idx % OFFSETS.length];
      return {
        id: m.id,
        name: m.nickname ?? m.name,
        lat: FAMILY_HOME.lat + o.dLat,
        lng: FAMILY_HOME.lng + o.dLng,
        tracking: m.trackingEnabled,
        lastLocationAt: m.lastLocationAt,
        relationship: m.relationship,
        idx,
      };
    }),
  ];
}

export function familyMapZones(zones: SafeZoneApi[]): FamilyMapZone[] {
  return zones.slice(0, 4).map((z, idx) => ({
    id: z.id,
    name: z.name,
    // Demo zones: Home stays on the alias home; the others sit ~1.4–1.6 km out so circles don't overlap.
    lat: FAMILY_HOME.lat + [0, 0.0135, -0.0105, 0.0015][idx % 4],
    lng: FAMILY_HOME.lng + [0, 0.0055, 0.0095, -0.0145][idx % 4],
    radiusM: z.radiusM,
  }));
}

export function familyAgo(iso: string | null, fallbackMin: number) {
  const t = iso ? new Date(iso).getTime() : Date.now() - fallbackMin * 60000;
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

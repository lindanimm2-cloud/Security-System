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

/** Demo positions for family members around the alias home. */
const OFFSETS = [
  { dLat: 0.0012, dLng: -0.0018 },
  { dLat: -0.0026, dLng: 0.0031 },
  { dLat: 0.0034, dLng: 0.0022 },
  { dLat: -0.0015, dLng: -0.0038 },
];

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
    // Demo zones are placed around the alias home so the family map reads clearly.
    lat: FAMILY_HOME.lat + [0, 0.004, -0.0045, 0.002][idx % 4],
    lng: FAMILY_HOME.lng + [0, 0.003, 0.0035, -0.005][idx % 4],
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

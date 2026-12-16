/**
 * Geo helpers for control-room operational panels.
 * Distances are great-circle (haversine) from real coordinates in the map data.
 * Travel time is an ESTIMATE at an assumed average urban response speed and is
 * always labelled "est." in the UI — never presented as a dispatched ETA.
 */

export const ASSUMED_RESPONSE_SPEED_KMH = 40;

export type LatLng = { lat: number; lng: number };

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function fmtKm(km: number | null | undefined): string {
  if (km == null || !Number.isFinite(km)) return '—';
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

/** "~7 min est." at the assumed speed (minimum 1 min). */
export function fmtEstEta(km: number | null | undefined, speedKmh = ASSUMED_RESPONSE_SPEED_KMH): string {
  if (km == null || !Number.isFinite(km)) return '—';
  const min = Math.max(1, Math.round((km / speedKmh) * 60));
  return `~${min} min est.`;
}

export const EST_FOOTNOTE = `est. = straight-line distance at ~${ASSUMED_RESPONSE_SPEED_KMH} km/h`;

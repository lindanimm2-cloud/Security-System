/** Demo / synthesized vehicle telemetry — no hardware claim. */

export type DemoTelemetry = {
  fuelPct: number;
  odoKm: number;
  engineHours: number;
  voltage: number;
  satellites: number;
  headingDeg: number;
  speedKph: number;
  altitudeM: number;
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function unit(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.0001 + salt) * 10000;
  return x - Math.floor(x);
}

/** Deterministic fake telemetry from an asset id (+ optional live speed). */
export function demoTelemetryFor(id: string, liveSpeed?: number | null): DemoTelemetry {
  const seed = hashSeed(id || 'asset');
  const u = (n: number) => unit(seed, n);
  const speedKph =
    typeof liveSpeed === 'number' && Number.isFinite(liveSpeed)
      ? Math.max(0, Math.round(liveSpeed))
      : Math.round(u(1) * 72);
  return {
    fuelPct: Math.round(28 + u(2) * 62),
    odoKm: Math.round(42000 + u(3) * 160000),
    engineHours: Math.round(1800 + u(4) * 9000),
    voltage: Number((12.2 + u(5) * 2.2).toFixed(1)),
    satellites: Math.round(8 + u(6) * 8),
    headingDeg: Math.round(u(7) * 359),
    speedKph,
    altitudeM: Math.round(15 + u(8) * 120),
  };
}

export function headingLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[i];
}

export type AssetMotionStatus = 'moving' | 'idling' | 'stopped' | 'offline' | 'alert';

export function motionStatusFromSpeed(
  speed: number | null | undefined,
  trackerStatus?: string | null,
  alert?: boolean,
): AssetMotionStatus {
  if (alert) return 'alert';
  const t = (trackerStatus ?? '').toUpperCase();
  if (t.includes('OFF') || t.includes('LOST') || t.includes('INACTIVE')) return 'offline';
  const s = typeof speed === 'number' ? speed : 0;
  if (s >= 5) return 'moving';
  if (s > 0) return 'idling';
  return 'stopped';
}

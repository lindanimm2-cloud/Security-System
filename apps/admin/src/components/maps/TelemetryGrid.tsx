'use client';

import { demoTelemetryFor, headingLabel, type DemoTelemetry } from '@/lib/demo-telemetry';
import type { MapTelemetry } from './map-types';

function mergeTelemetry(
  id: string,
  speed: number | null | undefined,
  telemetry?: MapTelemetry | null,
): DemoTelemetry {
  const demo = demoTelemetryFor(id, speed);
  return {
    fuelPct: telemetry?.fuelPct ?? demo.fuelPct,
    odoKm: telemetry?.odoKm ?? demo.odoKm,
    engineHours: telemetry?.engineHours ?? demo.engineHours,
    voltage: telemetry?.voltage ?? demo.voltage,
    satellites: telemetry?.satellites ?? demo.satellites,
    headingDeg: telemetry?.headingDeg ?? demo.headingDeg,
    speedKph: typeof speed === 'number' ? Math.round(speed) : demo.speedKph,
    altitudeM: telemetry?.altitudeM ?? demo.altitudeM,
  };
}

export function TelemetryGrid({
  assetId,
  speed,
  telemetry,
  compact,
}: {
  assetId: string;
  speed?: number | null;
  telemetry?: MapTelemetry | null;
  compact?: boolean;
}) {
  const t = mergeTelemetry(assetId, speed, telemetry);
  const cells = [
    { label: 'Odometer', value: `${t.odoKm.toLocaleString()} km` },
    { label: 'Engine hours', value: `${t.engineHours.toLocaleString()} hrs` },
    { label: 'Fuel', value: `${t.fuelPct}%` },
    { label: 'Voltage', value: `${t.voltage} V` },
    { label: 'Heading', value: `${t.headingDeg}° ${headingLabel(t.headingDeg)}` },
    { label: 'Altitude', value: `${t.altitudeM} m` },
    { label: 'Satellites', value: String(t.satellites) },
    { label: 'Speed', value: `${t.speedKph} km/h` },
  ];

  return (
    <div className={`telemetry-grid ${compact ? 'telemetry-grid--compact' : ''}`} aria-label="Demo telemetry">
      {cells.map((cell) => (
        <div key={cell.label} className="telemetry-grid__cell">
          <span className="telemetry-grid__label">{cell.label}</span>
          <strong className="telemetry-grid__value">{cell.value}</strong>
        </div>
      ))}
      <p className="telemetry-grid__note">Demo telemetry · not live hardware</p>
    </div>
  );
}

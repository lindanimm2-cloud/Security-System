'use client';

import type { PortalLiveAsset } from './PortalLiveSheet';
import { HOUSE_STATUS_META } from '@/lib/nexus-demo/places';
import { LiveStatusTicker } from '@/components/LiveStatusTicker';
import { LiveSyncPill } from '@/components/LiveSyncPill';

/** Default bottom bar on the Home / Live map: explains the map icons and filters the Family / Safe zones layers. */
export function MapOverviewCard({
  vehicles,
  homes,
  familyCount,
  zoneCount,
  showFamily,
  showZones,
  onPickAsset,
  onToggleFamily,
  onToggleZones,
}: {
  vehicles: PortalLiveAsset[];
  homes: PortalLiveAsset[];
  familyCount: number;
  zoneCount: number;
  showFamily: boolean;
  showZones: boolean;
  onPickAsset: (id: string) => void;
  onToggleFamily: () => void;
  onToggleZones: () => void;
}) {
  const vehicle = vehicles[0] ?? null;
  const home = homes[0] ?? null;
  const homeMeta = HOUSE_STATUS_META[home?.houseStatus ?? 'disarmed'];
  return (
    <div className="portal-live-sheet map-overview" data-map-overview data-tour="map-overview">
      <div className="map-overview__head">
        <strong>Live map</strong>
        <small>Tap an icon to inspect or filter</small>
        <LiveSyncPill className="map-overview__sync" />
      </div>
      <div className="map-overview__grid">
        {vehicle ? (
          <button type="button" className="map-overview__tile" onClick={() => onPickAsset(vehicle.id)} data-overview="vehicle" data-tour="vehicle">
            <span className="map-overview__ic map-overview__ic--vehicle" aria-hidden>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3Z" />
              </svg>
            </span>
            <span className="map-overview__txt">
              <strong>{vehicle.label}</strong>
              <small>
                <i style={{ background: vehicle.online === false ? '#71717a' : '#22c55e' }} />
                {vehicle.online === false ? 'Offline' : 'Online'} · {Math.round(vehicle.speed ?? 0)} km/h
              </small>
            </span>
          </button>
        ) : null}
        {home ? (
          <button type="button" className="map-overview__tile" onClick={() => onPickAsset(home.id)} data-overview="home" data-tour="home">
            <span className="map-overview__ic map-overview__ic--home" style={{ background: homeMeta.color }} aria-hidden>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor">
                <path d="M12 3.2 3.5 10.4a1 1 0 0 0 .65 1.77H5.5V20a1 1 0 0 0 1 1h3.75v-5.25h3.5V21H17.5a1 1 0 0 0 1-1v-7.83h1.35a1 1 0 0 0 .65-1.77L12 3.2z" />
              </svg>
            </span>
            <span className="map-overview__txt">
              <strong>{home.label}</strong>
              <small>
                <i style={{ background: homeMeta.color }} />
                {homeMeta.label}
              </small>
            </span>
          </button>
        ) : null}
        <button
          type="button"
          className={`map-overview__tile map-overview__tile--toggle${showFamily ? ' is-on' : ' is-off'}`}
          aria-pressed={showFamily}
          onClick={onToggleFamily}
          data-overview="family"
        >
          <span className="map-overview__ic map-overview__ic--family" aria-hidden>
            {familyCount}
          </span>
          <span className="map-overview__txt">
            <strong>Family</strong>
            <small>{familyCount} sharing · {showFamily ? 'Shown' : 'Hidden'}</small>
          </span>
        </button>
        <button
          type="button"
          className={`map-overview__tile map-overview__tile--toggle${showZones ? ' is-on' : ' is-off'}`}
          aria-pressed={showZones}
          onClick={onToggleZones}
          data-overview="zones"
        >
          <span className="map-overview__ic map-overview__ic--zone" aria-hidden>
            <i />
          </span>
          <span className="map-overview__txt">
            <strong>Safe zones</strong>
            <small>{zoneCount} {zoneCount === 1 ? 'zone' : 'zones'} · {showZones ? 'Shown' : 'Hidden'}</small>
          </span>
        </button>
      </div>
      <LiveStatusTicker
        className="map-overview__ticker"
        items={['Autonomous telemetry active', `${zoneCount} safe zones monitored`, familyCount ? `${familyCount} family sharing live location` : 'Family location idle', 'Signal strong', 'Control room link encrypted', 'Vehicle GPS synced']}
      />
    </div>
  );
}

'use client';

import Link from 'next/link';
import { TelemetryGrid } from '@/components/maps/TelemetryGrid';
import { demoTelemetryFor, motionStatusFromSpeed } from '@/lib/demo-telemetry';
import { useBottomSheet } from '@/hooks/useBottomSheet';

export type PortalLiveAsset = {
  id: string;
  kind: 'vehicle' | 'family' | 'self' | 'home';
  /** Alarm state for kind 'home' */
  houseStatus?: import('@/lib/nexus-demo/places').HouseStatus;
  headingDeg?: number;
  label: string;
  registration?: string | null;
  address?: string | null;
  lat: number;
  lng: number;
  speed?: number | null;
  online?: boolean;
  updatedAt?: string | null;
  href?: string;
  /** Vehicle immobilised by the client (shows a lock badge on the marker) */
  immobilised?: boolean;
};

export function PortalLiveSheet({
  asset,
  onCommand,
  onShare,
  onBack,
}: {
  asset: PortalLiveAsset | null;
  onCommand?: () => void;
  onShare?: () => void;
  /** Back to the Map overview bar. */
  onBack?: () => void;
}) {
  const sheet = useBottomSheet<HTMLDivElement>(asset?.id);
  if (!asset) {
    return (
      <div className="portal-live-sheet portal-live-sheet--empty">
        <p>Select a vehicle or family member on the map.</p>
      </div>
    );
  }

  const speed = asset.speed ?? demoTelemetryFor(asset.id).speedKph;
  const motion = motionStatusFromSpeed(speed, asset.online === false ? 'OFFLINE' : 'ONLINE');
  const time = asset.updatedAt
    ? new Date(asset.updatedAt).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })
    : new Date().toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
  const mapsUrl = `https://www.google.com/maps?q=${asset.lat},${asset.lng}`;

  return (
    <div className="portal-live-sheet sheet-drag" ref={sheet.ref} data-snap={sheet.snap}>
      <div className="sheet-drag__zone" {...sheet.dragProps}>
      <button className="portal-live-sheet__grab sheet-drag__handle" {...sheet.handleProps} />
      <div className="portal-live-sheet__head">
        {onBack ? (
          <button type="button" className="map-sheet-back" onClick={onBack} aria-label="Back to map overview" data-sheet-back>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        ) : null}
        <div className="portal-live-sheet__title">
          <span className="portal-live-sheet__car" aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3ZM7.8 15.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8.4 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
            </svg>
          </span>
          <div>
            <h2>{asset.label}</h2>
            <p data-sheet-peek>
              <span className={`portal-live-dot portal-live-dot--${motion}`} aria-hidden />
              {motion === 'offline' ? 'Offline' : 'Online'}
              {' · '}
              {Math.round(speed)} km/h
              {' · '}
              {time}
            </p>
            <p className="portal-live-sheet__address">
              <span className="portal-live-sheet__pin" aria-hidden />
              {asset.address || `${asset.lat.toFixed(5)}, ${asset.lng.toFixed(5)}`}
            </p>
          </div>
        </div>
      </div>
      </div>

      <div className="portal-live-sheet__actions">
        {asset.kind === 'vehicle' ? (
          <button type="button" className="portal-live-action" onClick={onCommand} data-tour="vehicle">
            <span className="portal-live-action__icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path d="M3.4 11.2 19.2 4.4a1 1 0 0 1 1.3 1.2l-2.6 14.2a1 1 0 0 1-1.7.5l-4.2-4.5-3.3 2.4a.8.8 0 0 1-1.3-.6V12l-3.7-1.1a1 1 0 0 1-.3-1.7Z" />
              </svg>
            </span>
            Command
          </button>
        ) : (
          <Link href="/portal/security" className="portal-live-action">
            <span className="portal-live-action__icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path d="M12 2 4.5 5.2v5.4c0 4.7 3.2 9 7.5 10.4 4.3-1.4 7.5-5.7 7.5-10.4V5.2L12 2Z" />
              </svg>
            </span>
            Protect
          </Link>
        )}
        <Link
          href={asset.href || (asset.kind === 'vehicle' ? `/portal/vehicles/${asset.id}` : '/portal/incidents')}
          className="portal-live-action"
        >
          <span className="portal-live-action__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 8v4.5l3 1.5" />
            </svg>
          </span>
          History
        </Link>
        <button
          type="button"
          className="portal-live-action"
          onClick={() => {
            if (onShare) onShare();
            else if (typeof navigator !== 'undefined' && navigator.share) {
              void navigator.share({ title: asset.label, url: mapsUrl });
            } else if (typeof navigator !== 'undefined') {
              void navigator.clipboard?.writeText(mapsUrl);
            }
          }}
        >
          <span className="portal-live-action__icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="18" cy="5" r="2.5" />
              <circle cx="6" cy="12" r="2.5" />
              <circle cx="18" cy="19" r="2.5" />
              <path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" />
            </svg>
          </span>
          Share
        </button>
      </div>

      {asset.kind === 'vehicle' && (
        <div className="portal-live-sheet__telemetry" data-sheet-full>
          <button type="button" className="sheet-drag__more" onClick={() => sheet.setSnap(sheet.snap === 'full' ? 'compact' : 'full')}>
            Fuel &amp; telemetry <span aria-hidden>{sheet.snap === 'full' ? '▾' : '▴'}</span>
          </button>
          <TelemetryGrid assetId={asset.id} speed={speed} compact />
        </div>
      )}
    </div>
  );
}

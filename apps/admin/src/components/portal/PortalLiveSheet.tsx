'use client';

import Link from 'next/link';
import { TelemetryGrid } from '@/components/maps/TelemetryGrid';
import { demoTelemetryFor, motionStatusFromSpeed } from '@/lib/demo-telemetry';

export type PortalLiveAsset = {
  id: string;
  kind: 'vehicle' | 'family' | 'self';
  label: string;
  registration?: string | null;
  address?: string | null;
  lat: number;
  lng: number;
  speed?: number | null;
  online?: boolean;
  updatedAt?: string | null;
  href?: string;
};

export function PortalLiveSheet({
  asset,
  onCommand,
  onShare,
}: {
  asset: PortalLiveAsset | null;
  onCommand?: () => void;
  onShare?: () => void;
}) {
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
    <div className="portal-live-sheet">
      <div className="portal-live-sheet__grab" aria-hidden />
      <div className="portal-live-sheet__head">
        <div className="portal-live-sheet__title">
          <span className="portal-live-sheet__car" aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <path d="M5 11.5 6.2 7.8A2 2 0 0 1 8.1 6.5h7.8a2 2 0 0 1 1.9 1.3L19 11.5h.5a1.5 1.5 0 0 1 0 3H19v1.2a1.3 1.3 0 0 1-2.6 0V14.5H7.6v1.2a1.3 1.3 0 0 1-2.6 0V14.5H4.5a1.5 1.5 0 0 1 0-3H5Zm2.1-3.2-.7 2.2h11.2l-.7-2.2a.5.5 0 0 0-.5-.3H7.6a.5.5 0 0 0-.5.3ZM7.8 15.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8.4 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
            </svg>
          </span>
          <div>
            <h2>{asset.label}</h2>
            <p>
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
        {asset.kind === 'vehicle' && (
          <a
            className="portal-live-sheet__street"
            href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${asset.lat},${asset.lng}`}
            target="_blank"
            rel="noreferrer"
            aria-label="Open Street View"
          >
            Street View
          </a>
        )}
      </div>

      <div className="portal-live-sheet__actions">
        {asset.kind === 'vehicle' ? (
          <button type="button" className="portal-live-action" onClick={onCommand}>
            <span className="portal-live-action__icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path d="M3.4 11.2 19.2 4.4a1 1 0 0 1 1.3 1.2l-2.6 14.2a1 1 0 0 1-1.7.5l-4.2-4.5-3.3 2.4a.8.8 0 0 1-1.3-.6V12l-3.7-1.1a1 1 0 0 1-.3-1.7Z" />
              </svg>
            </span>
            Command
          </button>
        ) : (
          <Link href="/portal/protect" className="portal-live-action">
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
        <details className="portal-live-sheet__telemetry">
          <summary>Fuel & telemetry</summary>
          <TelemetryGrid assetId={asset.id} speed={speed} compact />
        </details>
      )}
    </div>
  );
}

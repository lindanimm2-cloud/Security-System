import Link from 'next/link';
import type { ReactNode } from 'react';
import type { FeatureCard } from '@/lib/portal-nav';
import type { AccessMap } from '@/lib/subscription-plans';
import { featureLink, isLocked } from '@/lib/subscription-plans';

export function FeatureHub({
  title,
  subtitle,
  features,
  access,
  accessKey,
  children,
}: {
  title: string;
  subtitle?: string;
  features: FeatureCard[];
  access?: AccessMap | null;
  accessKey?: keyof AccessMap;
  children?: ReactNode;
}) {
  const sectionLocked = isLocked(access ?? null, accessKey);

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <p className="ec-kicker">4DS Protect</p>
          <h1>{title}</h1>
          {subtitle && <p className="ec-lede">{subtitle}</p>}
        </div>
        {sectionLocked && accessKey && (
          <Link href={`/portal/subscription/upgrade?addon=${accessKey === 'home' ? 'HOME_SECURITY' : accessKey === 'vehicle' ? 'VEHICLE_RESPONSE' : accessKey === 'family' ? 'FAMILY' : 'MEDICAL_PLUS'}`} className="btn-secondary">
            Upgrade plan
          </Link>
        )}
      </div>
      {children}
      <div className="feature-grid feature-grid--v2">
        {features.map((f) => {
          const locked = f.requiresAccess ? isLocked(access ?? null, f.requiresAccess) : sectionLocked;
          const href = f.href
            ? featureLink(f.href, access ?? null, f.requiresAccess, f.requiresAddon)
            : locked
              ? `/portal/subscription/upgrade${f.requiresAddon ? `?addon=${f.requiresAddon}` : ''}`
              : undefined;

          const inner = (
            <>
              <div className="feature-card-top">
                <span className="feature-ic" aria-hidden>
                  <FeatureIcon title={f.title} />
                </span>
                {locked ? (
                  <span className="feature-status feature-status--locked">Upgrade</span>
                ) : (
                  f.status && <span className="feature-status">{f.status}</span>
                )}
              </div>
              <h3 title={f.title}>{f.title}</h3>
              <p>{f.description}</p>
              <span className="feature-price">{f.price ?? '\u00a0'}</span>
              <span className="feature-action">
                {locked ? `Add from ${f.price ?? 'subscription'}` : f.action ?? 'Open'}
              </span>
            </>
          );

          return href ? (
            <Link key={f.title} href={href} className={`feature-card ${locked ? 'feature-card--locked' : ''}`}>
              {inner}
            </Link>
          ) : (
            <div key={f.title} className="feature-card feature-card--static">
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type IconKind = 'car' | 'pin' | 'lock' | 'fence' | 'wrench' | 'alert' | 'home' | 'shield' | 'sensor' | 'history' | 'camera' | 'play' | 'device' | 'people' | 'patrol' | 'heart' | 'family' | 'doc';

const ICON_RULES: [RegExp, IconKind][] = [
  [/registration/i, 'doc'],
  [/tracking|location|gps/i, 'pin'],
  [/lock|immobil/i, 'lock'],
  [/geofenc|zone/i, 'fence'],
  [/roadside|breakdown/i, 'wrench'],
  [/panic|report|alert/i, 'alert'],
  [/playback|footage|history/i, 'history'],
  [/cctv|camera/i, 'camera'],
  [/arm|alarm/i, 'shield'],
  [/sensor/i, 'sensor'],
  [/device/i, 'device'],
  [/visitor|family|member|child/i, 'people'],
  [/patrol|guard/i, 'patrol'],
  [/medical|health|wellness/i, 'heart'],
  [/profile|personal/i, 'family'],
  [/vehicle|car/i, 'car'],
  [/property|home/i, 'home'],
];

const ICON_PATHS: Record<IconKind, ReactNode> = {
  car: (<><path d="M5 16v-4l2-5h10l2 5v4" /><path d="M3 16h18v3H3z" /><circle cx="7" cy="19" r="1.2" /><circle cx="17" cy="19" r="1.2" /></>),
  pin: (<><path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" /></>),
  lock: (<><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>),
  fence: (<><path d="M4 20V9l2-3 2 3v11M10 20V9l2-3 2 3v11M16 20V9l2-3 2 3v11" /><path d="M3 13h18M3 17h18" /></>),
  wrench: (<><path d="M14.7 6.3a4 4 0 0 0-5.2 5.1L4 17l3 3 5.6-5.5a4 4 0 0 0 5.1-5.2l-2.4 2.4-2.3-.6-.6-2.3z" /></>),
  alert: (<><path d="M12 3 2.5 20h19z" /><path d="M12 9v5M12 17v.5" /></>),
  home: (<><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>),
  shield: (<><path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z" /><path d="M9 12l2.2 2.2L15.5 10" /></>),
  sensor: (<><circle cx="12" cy="12" r="2" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" /></>),
  history: (<><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" /><path d="M12 8v4l3 2" /></>),
  camera: (<><path d="M3 7h12v10H3z" /><path d="m15 11 6-3v8l-6-3" /></>),
  play: (<><circle cx="12" cy="12" r="9" /><path d="m10 8.5 6 3.5-6 3.5z" /></>),
  device: (<><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 18h2" /></>),
  people: (<><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.4c1.8.8 3 2.6 3 5.1" /></>),
  patrol: (<><circle cx="12" cy="6" r="2.5" /><path d="M12 8.5v5l-3 6M12 13.5l3 6M8 11l4-1.5 4 1.5" /></>),
  heart: (<><path d="M12 20.5S4 15.8 4 9.8A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.2c0 6-8 10.7-8 10.7z" /></>),
  family: (<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" /></>),
  doc: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h4" /></>),
};

function FeatureIcon({ title }: { title: string }) {
  const kind = ICON_RULES.find(([re]) => re.test(title))?.[1] ?? 'shield';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON_PATHS[kind]}
    </svg>
  );
}

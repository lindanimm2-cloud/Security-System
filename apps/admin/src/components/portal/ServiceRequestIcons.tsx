import type { ReactNode } from 'react';
import type { ServiceRequestKind } from '@/lib/service-requests';

export type ReqIconName = ServiceRequestKind | 'tray';

const PATHS: Record<ReqIconName, ReactNode> = {
  'check-in': (<><circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.5 1.5" /><path d="M9 3h6" /></>),
  journey: (<><path d="M6 20c0-4 4-4 6-8s6-4 6-8" /><circle cx="6" cy="20" r="1.8" /><circle cx="18" cy="4" r="1.8" /></>),
  escort: (<><path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z" /><path d="M9 12l2.2 2.2L15.5 10" /></>),
  wellness: (<><path d="M12 20.5S4 15.8 4 9.8A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.2c0 6-8 10.7-8 10.7z" /><path d="M7.5 12h2.2l1.3-2.2 1.8 4 1.2-1.8h2.5" /></>),
  roadside: (<><path d="M14.7 6.3a4 4 0 0 0-5.2 5.1L4 17l3 3 5.6-5.5a4 4 0 0 0 5.1-5.2l-2.4 2.4-2.3-.6-.6-2.3z" /></>),
  'share-location': (<><path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" /></>),
  tray: (<><path d="M4 13.5 6 5h12l2 8.5V19H4z" /><path d="M4 13.5h5l1.2 2h3.6l1.2-2h5" /></>),
};

export function ReqIcon({ name, size = 22 }: { name: ReqIconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}

export const REQUEST_TILES: Record<ServiceRequestKind, { icon: ReqIconName; desc: string }> = {
  'check-in': { icon: 'check-in', desc: 'Scheduled safety check-ins' },
  journey: { icon: 'journey', desc: 'Watch a trip until you arrive' },
  escort: { icon: 'escort', desc: 'Security escort for travel or cargo' },
  wellness: { icon: 'wellness', desc: 'Welfare call or home visit' },
  roadside: { icon: 'roadside', desc: 'Breakdown and roadside help' },
  'share-location': { icon: 'share-location', desc: 'Share GPS for a set time' },
};

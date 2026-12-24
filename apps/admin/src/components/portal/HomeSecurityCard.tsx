'use client';

import { useBottomSheet } from '@/hooks/useBottomSheet';
import { HomeSecurityPanel } from '@/components/portal/HomeSecurityPanel';
import { HomeSheetCctv } from '@/components/portal/HomeSheetCctv';

/** Bottom card on the live map for the home: arm/disarm, zones, gate, home panic, cameras. */
export function HomeSecurityCard({
  propertyId,
  camerasHref = '/portal/cameras',
  startPeek = false,
  layoutHref,
  onBack,
}: {
  propertyId: string;
  camerasHref?: string;
  /** Home panic: start collapsed so the zoomed-in house stays visible on the map. */
  startPeek?: boolean;
  /** Opens the 3D house layout. */
  layoutHref?: string;
  /** Back to the Map overview bar. */
  onBack?: () => void;
}) {
  const sheet = useBottomSheet<HTMLDivElement>(propertyId, startPeek ? 'peek' : 'compact');
  return (
    <div className="portal-live-sheet portal-home-card sheet-drag" ref={sheet.ref} data-snap={sheet.snap}>
      <div className="sheet-drag__zone hsec-card__grab" {...sheet.dragProps}>
        <button className="portal-live-sheet__grab sheet-drag__handle" {...sheet.handleProps} aria-label="Expand home card" />
      </div>
      {onBack ? (
        <button type="button" className="map-sheet-back map-sheet-back--home" onClick={onBack} aria-label="Back to map overview" data-sheet-back>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
        </button>
      ) : null}
      <HomeSecurityPanel compact camerasHref={camerasHref} layoutHref={layoutHref} cctv={<HomeSheetCctv camerasHref={camerasHref} propertyId={propertyId} />} />
    </div>
  );
}

'use client';

import { useBottomSheet } from '@/hooks/useBottomSheet';
import { HomeSecurityPanel } from '@/components/portal/HomeSecurityPanel';

/** Bottom card on the live map for the home: arm/disarm, zones, gate, home panic, cameras. */
export function HomeSecurityCard({
  propertyId,
  camerasHref,
  startPeek = false,
  layoutHref,
}: {
  propertyId: string;
  camerasHref?: string;
  /** Home panic: start collapsed so the zoomed-in house stays visible on the map. */
  startPeek?: boolean;
  /** Opens the 3D house layout. */
  layoutHref?: string;
}) {
  const sheet = useBottomSheet<HTMLDivElement>(propertyId, startPeek ? 'peek' : 'compact');
  return (
    <div className="portal-live-sheet portal-home-card sheet-drag" ref={sheet.ref} data-snap={sheet.snap}>
      <div className="sheet-drag__zone hsec-card__grab" {...sheet.dragProps}>
        <button className="portal-live-sheet__grab sheet-drag__handle" {...sheet.handleProps} aria-label="Expand home card" />
      </div>
      <HomeSecurityPanel compact camerasHref={camerasHref} layoutHref={layoutHref} />
    </div>
  );
}

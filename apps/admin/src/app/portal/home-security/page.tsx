'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { HomeSecurityPanel } from '@/components/portal/HomeSecurityPanel';

/** Client home security: arm / arm stay / disarm, zones, gate, home panic. */
export default function PortalHomeSecurityPage() {
  return (
    <PortalLayout>
      <div className="hsec-page">
        <HomeSecurityPanel title="Home" />
      </div>
    </PortalLayout>
  );
}

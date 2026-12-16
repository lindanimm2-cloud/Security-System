'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { HomeSecurityPanel } from '@/components/portal/HomeSecurityPanel';
import { House3DLayout } from '@/components/home/House3DLayout';

/** Client home security: arm / arm stay / disarm, zones, gate, home panic. */
export default function PortalHomeSecurityPage() {
  return (
    <PortalLayout>
      <div className="hsec-page">
        <House3DLayout />
        <HomeSecurityPanel title="Home" />
      </div>
    </PortalLayout>
  );
}

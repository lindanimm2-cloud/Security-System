'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { HomeSecurityPanel } from '@/components/portal/HomeSecurityPanel';
import { House3DLayout } from '@/components/home/House3DLayout';

export default function OwnerHomePage() {
  return (
    <PortalLayout>
      <div className="hsec-page">
        <House3DLayout />
        <HomeSecurityPanel camerasHref="/owner/cameras" title="My home" />
      </div>
    </PortalLayout>
  );
}

'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { PortalHomeOverview } from '@/components/portal/PortalHomeOverview';

/** Dashboard: the former Home overview, plus alarm controls and CCTV tiles. */
export default function PortalDashboardPage() {
  return (
    <PortalLayout>
      <PortalHomeOverview dashboard />
    </PortalLayout>
  );
}

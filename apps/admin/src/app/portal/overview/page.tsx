'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { PortalHomeOverview } from '@/components/portal/PortalHomeOverview';

export default function PortalOverviewPage() {
  return (
    <PortalLayout>
      <PortalHomeOverview />
    </PortalLayout>
  );
}

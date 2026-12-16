'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { ClientCamerasView } from '@/components/portal/ClientCamerasView';

export default function PortalCamerasPage() {
  return (
    <PortalLayout>
      <ClientCamerasView />
    </PortalLayout>
  );
}

'use client';

import { PortalLayout } from '@/components/portal/PortalLayout';
import { FleetAssistant } from '@/components/nexus/FleetAssistant';

export default function PortalAssistantPage() {
  return (
    <PortalLayout>
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>AI reports</h1>
            <p>Ask about your car and get a report you can download, email or send to WhatsApp.</p>
          </div>
        </header>
        <FleetAssistant scope="client" />
      </div>
    </PortalLayout>
  );
}

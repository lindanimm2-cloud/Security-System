'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { WhiteLabelSettings } from '@/components/nexus/WhiteLabelSettings';

export default function Page() {
  return (
    <ControlRoomLayout title="White-label">
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>White-label branding</h1>
            <p>Your logo, colours and sender identity across the portal, reports, emails and WhatsApp.</p>
          </div>
        </header>
        <WhiteLabelSettings />
      </div>
    </ControlRoomLayout>
  );
}

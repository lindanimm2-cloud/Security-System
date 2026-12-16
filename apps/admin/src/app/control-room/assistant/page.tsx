'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { FleetAssistant } from '@/components/nexus/FleetAssistant';

export default function AssistantPage() {
  return (
    <ControlRoomLayout title="AI assistant">
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>AI fleet assistant</h1>
            <p>Ask in plain language — get trip, fuel, safety and dashcam reports to download, email or send on WhatsApp.</p>
          </div>
        </header>
        <FleetAssistant scope="fleet" />
      </div>
    </ControlRoomLayout>
  );
}

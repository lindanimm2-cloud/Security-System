'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { FleetAnalytics } from '@/components/nexus/FleetAnalytics';

export default function Page() {
  return (
    <ControlRoomLayout title="Fleet analytics">
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>Fleet analytics</h1>
            <p>Distance, fuel, utilisation and driver safety across the fleet.</p>
          </div>
        </header>
        <FleetAnalytics />
      </div>
    </ControlRoomLayout>
  );
}

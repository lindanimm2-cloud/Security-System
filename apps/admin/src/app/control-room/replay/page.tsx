'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { TripReplay } from '@/components/nexus/TripReplay';

export default function Page() {
  return (
    <ControlRoomLayout title="Trip replay">
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>Trip replay</h1>
            <p>Scrub any trip — speed, heading, altitude and events along the route.</p>
          </div>
        </header>
        <TripReplay />
      </div>
    </ControlRoomLayout>
  );
}

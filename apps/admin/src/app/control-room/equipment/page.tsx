'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { EquipmentTracker } from '@/components/nexus/EquipmentTracker';

export default function Page() {
  return (
    <ControlRoomLayout title="Equipment">
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>Equipment & indoor tracking</h1>
            <p>Outdoor GPS assets and indoor beacons on 3D floor plans.</p>
          </div>
        </header>
        <EquipmentTracker />
      </div>
    </ControlRoomLayout>
  );
}

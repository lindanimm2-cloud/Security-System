'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { DashcamReview } from '@/components/nexus/DashcamReview';

export default function Page() {
  return (
    <ControlRoomLayout title="Dashcam review">
      <div className="nx">
        <header className="nx-head">
          <div>
            <h1>AI dashcam review</h1>
            <p>Review AI-flagged clips, mark them reviewed and share to WhatsApp.</p>
          </div>
        </header>
        <DashcamReview />
      </div>
    </ControlRoomLayout>
  );
}

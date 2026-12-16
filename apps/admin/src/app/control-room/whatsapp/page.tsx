'use client';

import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { WhatsAppConsole } from '@/components/nexus/WhatsAppConsole';

export default function WhatsAppPage() {
  return (
    <ControlRoomLayout title="WhatsApp">
      <WhatsAppConsole />
    </ControlRoomLayout>
  );
}

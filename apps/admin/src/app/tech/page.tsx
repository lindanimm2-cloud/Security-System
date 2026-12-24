'use client';

import { TechLayout } from '@/components/tech/TechLayout';
import { TechMapHome } from '@/components/tech/TechMapHome';

export default function TechnicianHomePage() {
  return (
    <TechLayout title="Field Jobs">
      <TechMapHome />
    </TechLayout>
  );
}

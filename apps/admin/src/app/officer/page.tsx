'use client';

import { OfficerLayout } from '@/components/officer/OfficerLayout';
import { OfficerMapHome } from '@/components/officer/OfficerMapHome';

export default function OfficerDashboardPage() {
  return (
    <OfficerLayout title="Field Operations">
      <OfficerMapHome />
    </OfficerLayout>
  );
}

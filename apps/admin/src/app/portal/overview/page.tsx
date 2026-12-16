'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingSpinner } from '@/components/LoadingSpinner';

/** Old "Home" route: the live map is the portal home now (old page lives on as Dashboard). */
export default function PortalOverviewPage() {
  const router = useRouter();
  useEffect(() => {
    const owner = window.location.pathname.startsWith('/owner/');
    router.replace(owner ? '/owner/live' : '/portal/live');
  }, [router]);
  return <LoadingSpinner label="Opening live map…" fullScreen />;
}

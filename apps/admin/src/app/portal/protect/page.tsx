'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingSpinner } from '@/components/LoadingSpinner';

/** Protect / Emergency Hub removed from the client portal: old route opens the live map. */
export default function RemovedPortalSectionPage() {
  const router = useRouter();
  useEffect(() => {
    const owner = window.location.pathname.startsWith('/owner/');
    router.replace(owner ? '/owner/live' : '/portal/live');
  }, [router]);
  return <LoadingSpinner label="Opening live map…" fullScreen />;
}

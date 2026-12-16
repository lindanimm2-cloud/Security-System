'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingSpinner } from '@/components/LoadingSpinner';

/** Merged into 4DS Assistant (/portal/bot). */
export default function AssistantRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    const owner = window.location.pathname.startsWith('/owner/');
    router.replace(owner ? '/owner/p/bot' : '/portal/bot');
  }, [router]);
  return <LoadingSpinner label="Opening 4DS Assistant…" fullScreen />;
}

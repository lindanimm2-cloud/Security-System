'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingSpinner } from '@/components/LoadingSpinner';

/** Family chat is part of the single unified Chat hub. */
export default function FamilyChatPage() {
  const router = useRouter();
  useEffect(() => {
    const owner = window.location.pathname.startsWith('/owner/');
    router.replace(owner ? '/owner/p/chat' : '/portal/chat');
  }, [router]);
  return <LoadingSpinner label="Opening chat…" fullScreen />;
}

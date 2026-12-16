'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function CommunicationsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/portal/chat');
  }, [router]);
  return null;
}

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { getSession } from '@/lib/auth';
import { ensureOwnerClientSession, isOwnerAdminSession } from '@/lib/owner-personal';

/** Only the OWNER role may open the personal owner section. */
export function OwnerGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!isOwnerAdminSession()) {
      router.replace(getSession('admin') ? '/control-room' : '/login');
      return;
    }
    void ensureOwnerClientSession().then(() => alive && setOk(true));
    return () => {
      alive = false;
    };
  }, [router]);
  if (!ok) return <LoadingSpinner label="Opening your personal section…" fullScreen />;
  return <>{children}</>;
}

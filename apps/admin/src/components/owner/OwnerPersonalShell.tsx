'use client';

import { usePathname } from 'next/navigation';
import { OwnerGuard } from './OwnerGuard';
import { OwnerTabBar } from './OwnerTabBar';
import { OwnerLinkKeeper } from './OwnerLinkKeeper';

/** Personal owner pages: owner check, then the reused client page (its tab bar swapped for the owner one). */
export function OwnerPersonalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const live = pathname.startsWith('/owner/live') || pathname.startsWith('/owner/cameras');
  return (
    <OwnerGuard>
      <div className={`owner-personal${live ? ' owner-personal--live' : ''}`} data-owner-personal="1">
        <OwnerLinkKeeper />
        {children}
        <OwnerTabBar />
      </div>
    </OwnerGuard>
  );
}

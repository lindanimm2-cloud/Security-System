'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MobileBottomNav, type MobileBottomNavItem } from '@/components/nav/MobileBottomNav';
import { PortalSosLauncher } from '@/components/portal/PortalSosLauncher';
import { isOwnerAdminSession } from '@/lib/owner-personal';

/** Mobile tab bar for the owner role only: control room, personal live map (SOS), cameras, more. */
export function OwnerTabBar() {
  const pathname = usePathname() ?? '';
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    setOwner(isOwnerAdminSession());
  }, [pathname]);
  if (!owner) return null;
  const inOwner = pathname.startsWith('/owner');
  const items: MobileBottomNavItem[] = [
    { href: '/owner/home', label: 'Home', icon: 'home' },
    { href: '/control-room', label: 'Control Panel', icon: 'dashboard' },
    { href: '/owner/live', label: 'Map', icon: 'live-map' },
    { href: '/owner/cameras', label: 'Cameras', icon: 'surveillance' },
    { href: '/owner/p/more', label: 'More', icon: 'more' },
  ];
  return (
    <div className={`owner-tabbar${inOwner ? ' owner-tabbar--owner' : ''}`}>
      <MobileBottomNav items={items} ariaLabel="Owner" center={<PortalSosLauncher variant="dock" />} />
    </div>
  );
}

'use client';

import { MobileBottomNav, type MobileBottomNavItem } from '@/components/nav/MobileBottomNav';
import { useSiteClient } from '@/components/site/SiteClientProvider';

export function SiteMobileBottomNav() {
  const { menuOpen, toggleMenu } = useSiteClient();
  const items: MobileBottomNavItem[] = [
    { href: '/', label: 'Home', icon: 'home', exact: true },
    { href: '/services', label: 'Services', icon: 'services' },
    { href: '/contact', label: 'Contact', icon: 'contacts' },
    { href: '/about', label: 'About', icon: 'overview' },
    { label: 'More', icon: 'more', onClick: toggleMenu, active: menuOpen },
  ];

  return (
    <MobileBottomNav
      items={items}
      className="mobile-bottom-nav--site"
      ariaLabel="Site"
    />
  );
}

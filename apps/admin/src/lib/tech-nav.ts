import type { NavIconName } from '@/components/nav/NavIcon';

export type TechNavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
};

export const TECH_NAV: TechNavItem[] = [
  { href: '/tech', label: 'Today’s jobs', icon: 'dashboard', exact: true },
  { href: '/tech/jobs', label: 'Install Jobs', icon: 'install' },
  { href: '/tech/map', label: 'Job map', icon: 'live-map' },
  { href: '/tech/team', label: 'My Team', icon: 'teams' },
  { href: '/tech/chat', label: 'Team Chat', icon: 'team-chat' },
  { href: '/tech/inventory', label: 'Inventory', icon: 'store' },
  { href: '/tech/cameras', label: 'CCTV kits', icon: 'surveillance' },
  { href: '/tech/profile', label: 'My Profile', icon: 'profile' },
  { href: '/tech/settings', label: 'Settings', icon: 'account' },
];

/** Flush mobile bottom bar — Map · Jobs · Inventory · More (no SOS button for technician) */
export const TECH_MOBILE_NAV: Array<TechNavItem & { mobileLabel: string }> = [
  { href: '/tech', label: 'Job map', mobileLabel: 'Map', icon: 'live-map', exact: true },
  { href: '/tech/jobs', label: 'Install Jobs', mobileLabel: 'Jobs', icon: 'install' },
  { href: '/tech/inventory', label: 'Inventory', mobileLabel: 'Inventory', icon: 'store' },
  { href: '/tech/settings', label: 'Settings', mobileLabel: 'More', icon: 'account' },
];

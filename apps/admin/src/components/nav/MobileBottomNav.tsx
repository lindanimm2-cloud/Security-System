'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { NavIcon, type NavIconName } from '@/components/nav/NavIcon';
import { navHrefIsActive } from '@/lib/nav-active';

export type MobileBottomNavItem = {
  href?: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
  /** When set, renders a button instead of a link (e.g. open cart). */
  onClick?: () => void;
  badge?: number | string;
  /** Force active state (e.g. cart drawer open). */
  active?: boolean;
};

type MobileBottomNavProps = {
  items: MobileBottomNavItem[];
  className?: string;
  /** Accessible name for the nav landmark. */
  ariaLabel?: string;
  /** Raised centre control (e.g. client SOS). Items split evenly around it. */
  center?: ReactNode;
};

function isItemActive(
  pathname: string,
  item: MobileBottomNavItem,
  candidates: string[],
): boolean {
  if (typeof item.active === 'boolean') return item.active;
  if (!item.href) return false;
  return navHrefIsActive(pathname, item.href, item.exact, candidates);
}

export function MobileBottomNav({
  items,
  className = '',
  ariaLabel = 'Primary',
  center,
}: MobileBottomNavProps) {
  const pathname = usePathname();

  if (!items.length) return null;

  const candidates = items
    .map((item) => item.href)
    .filter((href): href is string => Boolean(href));

  const renderItem = (item: MobileBottomNavItem) => {
    const active = isItemActive(pathname, item, candidates);
    const classNames = [
      'mobile-bottom-nav__item',
      active ? 'mobile-bottom-nav__item--active' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const tourSlug = item.href ? item.href.split('/').filter(Boolean).pop() : undefined;
    const tour = ariaLabel === 'Client Portal' || ariaLabel === 'Owner'
      ? ariaLabel === 'Owner'
        ? (item.href === '/owner/p/more' ? 'nav-more' : item.href === '/owner/live' ? 'nav-live' : item.href === '/owner/cameras' ? 'nav-cameras' : undefined)
        : item.href === '/portal/settings' ? 'settings' : tourSlug ? `nav-${tourSlug}` : undefined
      : undefined;

    const content = (
      <>
        <span className="mobile-bottom-nav__icon-wrap">
          <NavIcon name={item.icon} size={22} className="mobile-bottom-nav__icon" />
          {item.badge != null && item.badge !== 0 && item.badge !== '0' ? (
            <span className="mobile-bottom-nav__badge">{item.badge}</span>
          ) : null}
        </span>
        <span className="mobile-bottom-nav__label">{item.label}</span>
      </>
    );

    if (item.onClick) {
      return (
        <button
          key={item.label}
          type="button"
          data-tour={tour}
          className={classNames}
          onClick={item.onClick}
          aria-current={active ? 'page' : undefined}
          title={item.label}
        >
          {content}
        </button>
      );
    }

    if (!item.href) return null;

    return (
      <Link
        key={item.href}
        href={item.href}
        data-tour={tour}
        className={classNames}
        aria-current={active ? 'page' : undefined}
        title={item.label}
      >
        {content}
      </Link>
    );
  };

  return (
    <nav
      className={`mobile-bottom-nav${center ? ' mobile-bottom-nav--centered' : ''} ${className}`.trim()}
      aria-label={ariaLabel}
      data-tour={ariaLabel === 'Client Portal' || ariaLabel === 'Owner' ? 'nav-dock' : undefined}
    >
      <div className="mobile-bottom-nav__pill">
        {center ? (
          <>
            <div className="mobile-bottom-nav__group">{items.slice(0, Math.floor(items.length / 2)).map(renderItem)}</div>
            <div className="mobile-bottom-nav__center">{center}</div>
            <div className="mobile-bottom-nav__group">{items.slice(Math.floor(items.length / 2)).map(renderItem)}</div>
          </>
        ) : (
          items.map(renderItem)
        )}
      </div>
    </nav>
  );
}

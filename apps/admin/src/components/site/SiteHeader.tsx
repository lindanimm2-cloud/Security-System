'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSiteClient } from '@/components/site/SiteClientProvider';
import { ThemeToggle } from '@/components/ThemeToggle';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Services' },
  { href: '/about', label: 'About' },
  { href: '/careers', label: 'Careers' },
  { href: '/contact', label: 'Contact' },
  { href: '/portal/login', label: 'Portal' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { menuOpen, setMenuOpen, toggleMenu } = useSiteClient();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, setMenuOpen]);

  return (
    <>
      <div className="nx-utility-bar">
        <div className="nx-utility-bar-inner">
          <div>
            <strong>4DS Nexus</strong>
            {' · '}
            24/7 control room · Protection · Response
          </div>
          <div className="nx-utility-links">
            <ThemeToggle className="theme-toggle--compact nx-utility-theme" />
            <Link href="/contact">Sales desk</Link>
            <Link href="/login" className="nx-utility-employee">
              Login
            </Link>
          </div>
        </div>
      </div>

      <header className={`nx-header${scrolled ? ' nx-header--scrolled' : ''}`}>
        <div className="nx-header-inner">
          <Link href="/" className="nx-logo" onClick={() => setMenuOpen(false)}>
            <Image
              src="/brand/4ds-logo.png"
              alt="4DS Nexus"
              width={140}
              height={36}
              className="nx-logo-img"
              priority
            />
            <span className="nx-logo-word">
              4DS <em>Nexus</em>
            </span>
          </Link>

          <nav className={`nx-nav ${menuOpen ? 'nx-nav--open' : ''}`}>
            {NAV.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active ? 'nx-nav-link nx-nav-link--active' : 'nx-nav-link'
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="nx-header-actions">
            <ThemeToggle className="theme-toggle--compact nx-header-theme" />
            <Link
              href="/contact"
              className="nx-btn nx-btn--primary nx-btn--sm"
              onClick={() => setMenuOpen(false)}
            >
              Request quote
            </Link>
            <Link
              href="/login"
              className="nx-btn nx-btn--employee nx-btn--sm"
              onClick={() => setMenuOpen(false)}
            >
              Login
            </Link>
            <button
              type="button"
              className="nx-nav-toggle"
              aria-expanded={menuOpen}
              aria-label="Menu"
              onClick={toggleMenu}
            >
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

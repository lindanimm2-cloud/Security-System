'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AuthSession, clearSession } from '@/lib/auth';
import { NavIcon } from '@/components/nav/NavIcon';
import { TECH_MOBILE_NAV, TECH_NAV } from '@/lib/tech-nav';
import { navHrefIsActive } from '@/lib/nav-active';
import { BrandMark } from './BrandMark';
import { NavClock } from './NavClock';
import { ThemeToggle } from './ThemeToggle';
import { roleDisplayLabel } from '@/lib/role-labels';
import { MobileBottomNav } from './nav/MobileBottomNav';
import { AlertBannerHost } from './AlertBannerHost';
import { techApi, type ApiResponse } from '@/lib/api-client';
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';
import { useActionHandoff } from '@/hooks/useActionHandoff';
import { shouldBackgroundPoll } from '@/lib/demo/is-demo-mode';
import { SidebarCollapseButton, SidebarWebsiteLink, SignOutIcon } from './nav/SidebarCollapseButton';
import { ShellRouteActions } from './nav/ShellRouteActions';

export function TechShell({
  session,
  children,
  title,
}: {
  session: AuthSession;
  children: React.ReactNode;
  title?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeJobs, setActiveJobs] = useState(0);
  const { collapsed, toggle } = useSidebarCollapsed();
  const handoff = useActionHandoff();

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const res = await techApi.get<
          ApiResponse<{ stats?: { active?: number; scheduled?: number } }>
        >('/store/tech/me');
        if (cancelled) return;
        const s = res.data?.stats;
        setActiveJobs((s?.active ?? 0) + (s?.scheduled ?? 0));
      } catch {
        /* keep last */
      }
    }
    void poll();
    if (!shouldBackgroundPoll()) {
      return () => {
        cancelled = true;
      };
    }
    const id = window.setInterval(() => void poll(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    document.documentElement.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [menuOpen]);

  useEffect(() => {
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
  }, []);

  function logout() {
    handoff.begin('sign-out', () => {
      clearSession('technician');
      router.push('/tech/login');
    });
  }

  function isActive(href: string, exact?: boolean) {
    return navHrefIsActive(
      pathname,
      href,
      exact,
      TECH_NAV.map((item) => item.href),
    );
  }

  return (
    <>
      {handoff.overlay}
    <div className={`shell shell--officer shell--tech shell--ops shell--with-bottom-nav${pathname === "/tech" ? " shell--field-map" : ""}`}>
      <header className="mobile-shell-header mobile-shell-header--officer">
        <button
          type="button"
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        >
          <span className={`menu-toggle-icon ${menuOpen ? 'menu-toggle-icon--open' : ''}`} />
        </button>
        <BrandMark variant="officer" compact />
        <h1 className="mobile-shell-header__title">
          Security Operations
          <span className="mobile-shell-header__live">Live</span>
        </h1>
        <div className="mobile-topbar-actions">
          <ShellRouteActions homeHref="/tech" compact />
          <NavClock compact />
          <ThemeToggle className="theme-toggle--compact" />
        </div>
      </header>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        className={`officer-sidebar ${menuOpen ? 'officer-sidebar--open' : ''} ${collapsed ? 'sidebar--collapsed' : ''}`}
      >
        <div className="officer-sidebar-brand">
          <SidebarCollapseButton collapsed={collapsed} onClick={toggle} />
        </div>
        <nav className="officer-sidebar-nav">
          {TECH_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-label={item.label}
              className={`officer-sidebar-link ${isActive(item.href, item.exact) ? 'officer-sidebar-link--active' : ''}`}
            >
              <span className="sidebar-link__icon">
                <NavIcon name={item.icon} size={collapsed ? 20 : 18} />
              </span>
              <span className="sidebar-link__label">{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="officer-sidebar-footer">
          <div className="officer-sidebar-user sidebar-user-copy">
            {session.user.firstName} {session.user.lastName}
          </div>
          <span className="officer-sidebar-role sidebar-user-copy">
            {session.user.jobTitle || roleDisplayLabel(session.user.role)}
          </span>
          <SidebarWebsiteLink />
          <button
            type="button"
            className="btn-ghost btn-ghost--full sidebar-signout"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <SignOutIcon />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="shell-main">
        <header className="topbar">
          <div className="topbar-brand">
            <BrandMark variant="officer" compact showProduct={false} href={false} />
            <div>
              <h1>{title ?? 'Security Operations'}</h1>
              <p>4DS Solutions · Field installation & CCTV</p>
            </div>
          </div>
          <div className="topbar-actions">
            <ShellRouteActions homeHref="/tech" />
            <NavClock />
            <ThemeToggle className="theme-toggle--compact" />
          </div>
        </header>
        <main className="shell-content">{children}</main>
      </div>
      <MobileBottomNav
        items={TECH_MOBILE_NAV.map((item) => ({
          href: item.href,
          label: item.mobileLabel,
          icon: item.icon,
          exact: item.exact,
          badge: (item.href === '/tech' || item.href === '/tech/jobs') && activeJobs > 0 ? activeJobs : undefined,
        }))}
        ariaLabel="Technician"
      />
    </div>
    </>
  );
}

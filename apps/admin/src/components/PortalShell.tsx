'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AuthSession, clearSession } from '@/lib/auth';
import { filterPortalNav, portalMobileNav, portalPathRequiresAccess } from '@/lib/portal-nav';
import { useSubscriptionAccess } from '@/hooks/useSubscriptionAccess';
import { PortalNotificationCenter } from './portal/PortalNotificationCenter';
import { MiniCallSafetyBar } from './portal/MiniCallSafetyBar';
import { PortalPermissionsBanner } from './portal/PortalPermissions';
import { PortalNavClock } from './portal/PortalNavClock';
import { PortalProtectionBadge } from './portal/PortalProtectionBadge';
import { BrandMark } from './BrandMark';
import { MobileBottomNav } from './nav/MobileBottomNav';
import { clientApi } from '@/lib/api-client';
import { useActionHandoff } from '@/hooks/useActionHandoff';
import { getOrCreateLocalDeviceId } from '@/lib/device-security';
import { jobKickerForEngagementKind, shouldShowPortalWelcome } from '@/lib/temp-engagements';
import { FloatingSupportDock } from './FloatingSupportDock';
import { MiniChatHost } from '@/components/chat/MiniChatHost';
import { ClientTutorial } from '@/components/portal/ClientTutorial';
import { TUTORIAL_PREPARE_EVENT, type TutorialPrepareDetail } from '@/lib/client-tutorial';
import { SafetySensorsHost } from '@/components/portal/SafetySensorsHost';
import { AlertBannerHost } from '@/components/AlertBannerHost';
import { ShellRouteActions } from './nav/ShellRouteActions';
import { PortalAmbientProvider, usePortalAmbient } from './portal/PortalAmbientProvider';
import { PortalHomeStatusLight } from './portal/PortalHomeStatusLight';
import { PortalOpsRail } from './portal/PortalOpsRail';
import { PortalSosLauncher } from './portal/PortalSosLauncher';
import { PortalSosProvider } from './portal/PortalSosContext';

/** Pages reached from the More tab (no tab of their own). */
const PORTAL_PAGE_TITLES: [RegExp, string][] = [
  [/^\/owner\/home/, 'My home'],
  [/^\/portal\/more/, 'More'],
  [/^\/portal\/settings/, 'Settings'],
  [/^\/portal\/profile/, 'Profile'],
  [/^\/portal\/updates/, 'Alerts'],
  [/^\/portal\/subscription/, 'Subscription'],
  [/^\/portal\/billing/, 'Payments & billing'],
  [/^\/portal\/family/, 'Family'],
  [/^\/portal\/medical/, 'Medical'],
  [/^\/portal\/vehicles/, 'Vehicles'],
  [/^\/portal\/home/, 'Home security'],
  [/^\/portal\/home-security/, 'Home security'],
  [/^\/portal\/incidents/, 'History'],
  [/^\/portal\/security/, 'Security'],
  [/^\/portal\/messages|^\/portal\/communications|^\/portal\/chat/, 'Messages'],
  [/^\/portal\/contacts/, 'Contacts'],
  [/^\/portal\/safe-zones/, 'Safe zones'],
  [/^\/portal\/location/, 'Location'],
  [/^\/portal\/documents/, 'Documents'],
  [/^\/portal\/theft/, 'Theft recovery'],
  [/^\/portal\/protect|^\/portal\/emergency/, 'Protect'],
  [/^\/portal\/requests/, 'Requests'],
  [/^\/portal\/overview/, 'Overview'],
  [/^\/portal\/welcome/, 'Welcome'],
];
function portalPageTitle(pathname: string) {
  pathname = pathname.replace(/^\/owner\/p\//, '/portal/');
  return PORTAL_PAGE_TITLES.find(([re]) => re.test(pathname))?.[1] ?? '4DS Protect';
}

function isMoreRoute(pathname: string) {
  return /^\/portal\/(?:more|updates|settings|profile|subscription|billing|security|personal|requests|documents|messages|communications|family|safe-zones|location|vehicles|theft|medical|contacts|evidence|bot|assistant|ai|chat|protect|emergency)(?:\/|$)/.test(pathname);
}

export function PortalShell({
  session,
  children,
}: {
  session: AuthSession;
  children: React.ReactNode;
}) {
  return (
    <PortalAmbientProvider>
      <PortalSosProvider>
        <PortalShellInner session={session}>{children}</PortalShellInner>
      </PortalSosProvider>
    </PortalAmbientProvider>
  );
}

function PortalShellInner({
  session,
  children,
}: {
  session: AuthSession;
  children: React.ReactNode;
}) {
  const { ambient } = usePortalAmbient();
  const router = useRouter();
  const rawPathname = usePathname();
  // Owner copies of portal pages live under /owner/p/<path>; treat them as the portal path.
  const pathname = (rawPathname ?? '').replace(/^\/owner\/p\//, '/portal/');
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const handoff = useActionHandoff();
  const { access, loading: accessLoading, tierCode, engagement, jobOnly } = useSubscriptionAccess();
  const jobMode = Boolean(engagement);
  const hideQuickActions =
    /^\/portal\/(?:chat|messages|communications|family\/chat|contacts)(?:\/|$)/.test(pathname) ||
    // More is a list of rows; the chat bubble would sit on top of them (Family Chat / Control Room Chat are in the list).
    pathname === '/portal/more';
  const hasPanicConsole = pathname === '/portal/live';
  // Raised SOS in the centre of the phone tab bar (client emergency access).
  const showSosDock = !accessLoading && Boolean(access?.emergency);
  const showSilentFab =
    !hasPanicConsole && /^\/portal\/security(?:\/|$)/.test(pathname);

  const navSections = useMemo(() => {
    const sections = filterPortalNav(access, accessLoading, undefined, { jobOnly });
    // Side drawer: Settings / Profile / Alerts live in a final "Account & preferences" section.
    const prefHrefs = new Set(['/portal/settings', '/portal/profile', '/portal/updates']);
    const prefs = sections.flatMap((section) => section.items).filter((item) => prefHrefs.has(item.href));
    const trimmed = sections
      .map((section) => ({ ...section, items: section.items.filter((item) => !prefHrefs.has(item.href)) }))
      .filter((section) => section.items.length > 0);
    const withPrefs = prefs.length
      ? [
          ...trimmed,
          {
            title: 'Account & preferences',
            icon: 'account' as (typeof sections)[number]['icon'],
            items: ['/portal/settings', '/portal/profile', '/portal/updates']
              .map((href) => prefs.find((item) => item.href === href))
              .filter((item): item is (typeof prefs)[number] => Boolean(item))
              .map((item) => (item.href === '/portal/updates' ? { ...item, label: 'Alerts' } : item)),
          },
        ]
      : trimmed;
    if (tierCode !== 'PREMIUM') return withPrefs;
    return withPrefs.map((section) => ({
      ...section,
      items: section.items.filter((item) => item.href !== '/portal/subscription/upgrade'),
    }));
  }, [access, accessLoading, tierCode, jobOnly]);

  // Unread count for the Alerts tab badge (refreshes when notifications change).
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      clientApi
        .get<{ data?: { notifications?: { isRead?: boolean }[] } }>('/client/notifications')
        .then((r) => {
          if (alive) setUnreadAlerts((r?.data?.notifications ?? []).filter((n) => !n.isRead).length);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener('4ds-notifications-changed', load);
    return () => {
      alive = false;
      window.removeEventListener('4ds-notifications-changed', load);
    };
  }, []);

  const mobileNavItems = useMemo(
    () =>
      portalMobileNav(access, accessLoading, { jobOnly }).map((item) => ({
        href: item.href,
        label: item.mobileLabel,
        icon: item.icon,
        exact: item.exact,
        badge: item.href === '/portal/updates' && unreadAlerts > 0 ? (unreadAlerts > 9 ? '9+' : unreadAlerts) : undefined,
        // More hosts Settings, profile and every secondary page — keep it lit there.
        active: item.href === '/portal/more' ? isMoreRoute(pathname) : undefined,
      })),
    [access, accessLoading, jobOnly, unreadAlerts, pathname],
  );

  useEffect(() => {
    if (accessLoading || !access) return;
    const required = portalPathRequiresAccess(pathname);
    if (required && !access[required]) {
      router.replace('/portal/subscription/upgrade');
    }
  }, [access, accessLoading, pathname, router]);

  useEffect(() => {
    setMoreOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!jobMode) return;
    if (!shouldShowPortalWelcome()) return;
    router.replace('/portal/welcome');
  }, [jobMode, router]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const publicId = getOrCreateLocalDeviceId();
    void clientApi.post('/client/security/devices/heartbeat', { publicId }).catch(() => undefined);
  }, []);

  useEffect(() => {
    document.body.style.overflow = moreOpen || mobileMenuOpen ? 'hidden' : '';
    document.documentElement.style.overflow = moreOpen || mobileMenuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [moreOpen, mobileMenuOpen]);

  // The final tour step opens the menu to point at the Settings entry.
  useEffect(() => {
    let opened = false;
    const onPrepare = (e: Event) => {
      const detail = (e as CustomEvent<TutorialPrepareDetail>).detail;
      if (detail?.settingsMenu) {
        if (!document.querySelector('.portal-rail__more [data-tour="settings"]')) {
          opened = true;
          setMobileMenuOpen(true);
        }
      } else if (opened) {
        opened = false;
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener(TUTORIAL_PREPARE_EVENT, onPrepare);
    return () => window.removeEventListener(TUTORIAL_PREPARE_EVENT, onPrepare);
  }, []);

  function logout() {
    handoff.begin('sign-out', () => {
      clearSession('client');
      router.push('/portal/login');
    });
  }

  function openNotifications() {
    const bell =
      document.getElementById('portal-notification-bell') ??
      document.getElementById('portal-notification-bell-mobile');
    bell?.click();
  }

  const title =
    jobMode && engagement
      ? `${jobKickerForEngagementKind(engagement.kind)} desk`
      : 'Protection Dashboard';

  return (
    <>
      {handoff.overlay}
      <div
        className={`shell shell--portal shell--ops shell--portal-ops shell--with-bottom-nav${
          (pathname === '/portal/live' || pathname.startsWith('/portal/live/') || pathname === '/portal/cameras' || pathname === '/owner/live' || pathname === '/owner/cameras')
            ? ' shell--portal-live'
            : ''
        }`}
        data-portal-ambient={ambient}
        data-job-mode={jobMode ? '1' : undefined}
        data-portal-live={
          (pathname === '/portal/live' || pathname.startsWith('/portal/live/') || pathname === '/portal/cameras' || pathname === '/owner/live' || pathname === '/owner/cameras') ? '1' : undefined
        }
      >
        <header className="mobile-shell-header mobile-shell-header--portal portal-float-header">
          <div className="portal-float-header__card portal-float-header__title-card">
            <button
              type="button"
              className="portal-float-header__btn"
              aria-label="Go back"
              onClick={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) router.back();
                else router.push('/portal/live');
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <h1 className="portal-float-header__title">
              {jobMode && engagement ? jobKickerForEngagementKind(engagement.kind) : portalPageTitle(pathname)}
            </h1>
          </div>
          <div className="portal-float-header__actions">
            <button
              type="button"
              className="portal-float-header__card portal-float-header__sq menu-toggle"
              onClick={() => {
                setMobileMenuOpen((open) => {
                  const next = !open;
                  if (!next) setMoreOpen(false);
                  return next;
                });
              }}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            >
              <span className={`menu-toggle-icon ${mobileMenuOpen ? 'menu-toggle-icon--open' : ''}`} />
            </button>
            <span className="portal-float-header__card portal-float-header__sq portal-float-header__bell">
              <PortalNotificationCenter bellId="portal-notification-bell-mobile" />
            </span>
          </div>
        </header>

        {(moreOpen || mobileMenuOpen) && (
          <button
            type="button"
            className="portal-rail-scrim"
            aria-label="Close menu"
            onClick={() => {
              setMoreOpen(false);
              setMobileMenuOpen(false);
            }}
          />
        )}

        <PortalOpsRail
          sections={navSections}
          pathname={pathname}
          expanded={moreOpen || mobileMenuOpen}
          mobileOpen={mobileMenuOpen}
          onToggle={() => {
            setMoreOpen((open) => {
              const next = !open;
              if (next) setMobileMenuOpen(true);
              return next;
            });
          }}
          jobOnly={jobOnly}
          onNotifications={openNotifications}
          onSignOut={logout}
          onNavigate={() => {
            setMoreOpen(false);
            setMobileMenuOpen(false);
          }}
        />

        <div className="shell-main portal-shell-main portal-shell-main--rail">
          <header className="topbar topbar--portal">
            <div className="topbar-brand">
              <BrandMark variant="portal" compact showProduct={false} href={false} />
              <div>
                <h1>{title}</h1>
                <p>
                  {session.user.firstName} {session.user.lastName} ·{' '}
                  {session.user.tenant?.name ?? '4DS Protection'}
                </p>
              </div>
            </div>
            <div className="topbar-actions">
              <ShellRouteActions homeHref="/portal" />
              <PortalNavClock />
              {jobOnly ? null : <PortalHomeStatusLight />}
              <PortalProtectionBadge />
              <span className="portal-topbar-notify">
                <PortalNotificationCenter bellId="portal-notification-bell" />
              </span>
            </div>
          </header>
          <main className="portal-main portal-main--with-sidebar portal-main--with-call-bar">
            <PortalPermissionsBanner />
            {children}
          </main>
        </div>

        {!hideQuickActions && (
          <div className="portal-floating-actions" aria-label="Portal quick actions">
            <FloatingSupportDock chatHref="/portal/chat" className="support-fab-dock--inline" miniChat />
            <MiniChatHost />
            {!showSilentFab ? null : <MiniCallSafetyBar variant="docked" />}
          </div>
        )}
        <ClientTutorial />
        <SafetySensorsHost />
        <AlertBannerHost />
        <MobileBottomNav
          items={mobileNavItems}
          ariaLabel="Client Portal"
          center={showSosDock ? <PortalSosLauncher variant="dock" useRegistered /> : undefined}
        />
      </div>
    </>
  );
}

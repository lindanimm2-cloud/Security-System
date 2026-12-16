'use client';

import { useMemo } from 'react';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { SettingsHub, useSettingsDialogs, type SettingsSection } from '@/components/settings/SettingsHub';
import { useSubscriptionAccess } from '@/hooks/useSubscriptionAccess';
import { clearSession, getSession } from '@/lib/auth';
import { filterPortalNav } from '@/lib/portal-nav';
import { roleDisplayLabel } from '@/lib/role-labels';

/**
 * More tab: Settings, profile, preferences and every secondary portal page
 * (everything in the side menu), so nothing is lost now that the tab bar
 * holds Live · Cameras · SOS · History · Alerts · More.
 */
export default function PortalMorePage() {
  return (
    <PortalLayout>
      <PortalMoreContent />
    </PortalLayout>
  );
}

function PortalMoreContent() {
  const session = getSession('client');
  const user = session?.user;
  const { setAppearanceOpen, dialogs } = useSettingsDialogs();
  const { access, loading, tierCode, jobOnly } = useSubscriptionAccess();

  const sections = useMemo<SettingsSection[]>(() => {
    const top: SettingsSection = {
      title: 'Account & preferences',
      items: [
        { id: 'settings', label: 'Settings', icon: 'settings', href: '/portal/settings', hint: 'Security, devices, plan' },
        { id: 'profile', label: 'Profile', icon: 'profile', href: '/portal/profile' },
        { id: 'appearance', label: 'Appearance', icon: 'personal', hint: 'Light, dark, or system', onClick: () => setAppearanceOpen(true) },
        { id: 'alerts', label: 'Alerts', icon: 'updates', href: '/portal/updates', hint: 'Notifications & security updates' },
      ],
    };
    const seen = new Set(['/portal/settings', '/portal/profile', '/portal/updates']);
    const nav = filterPortalNav(access, loading, undefined, { jobOnly })
      .map((section) => ({
        title: section.title,
        items: section.items
          .filter((item) => {
            if (tierCode === 'PREMIUM' && item.href === '/portal/subscription/upgrade') return false;
            if (seen.has(item.href)) return false;
            seen.add(item.href);
            return true;
          })
          .map((item) => ({ id: item.href, label: item.label, icon: item.icon, href: item.href })),
      }))
      .filter((section) => section.items.length > 0);
    // Account & preferences goes last, after Overview … Account.
    return [...nav, top];
  }, [access, loading, tierCode, jobOnly, setAppearanceOpen]);

  if (!user) return <p className="text-muted">Sign in to see more.</p>;

  return (
    <>
      <SettingsHub
        title="More"
        lede={null}
        backHref="/portal/live"
        profile={{
          firstName: user.firstName,
          lastName: user.lastName,
          roleLabel: roleDisplayLabel(user.role) || 'Client',
          orgLabel: user.tenant?.name ?? '4DS Solutions',
          profileHref: '/portal/profile',
        }}
        sections={sections}
        footer={
          <button
            type="button"
            className="settings-hub__signout"
            onClick={() => {
              clearSession('client');
              window.location.href = '/portal/login';
            }}
          >
            Sign out
          </button>
        }
      />
      {dialogs}
    </>
  );
}

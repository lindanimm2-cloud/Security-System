'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { clientApi } from '@/lib/api-client';

/** Unread client alerts (refreshes when notifications change). */
export function useUnreadAlerts() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      clientApi
        .get<{ data?: { notifications?: { isRead?: boolean }[] } }>('/client/notifications')
        .then((r) => {
          if (alive) setUnread((r?.data?.notifications ?? []).filter((n) => !n.isRead).length);
        })
        .catch(() => undefined);
    void load();
    const t = window.setInterval(load, 30000);
    window.addEventListener('4ds-notifications-changed', load);
    return () => {
      alive = false;
      window.clearInterval(t);
      window.removeEventListener('4ds-notifications-changed', load);
    };
  }, []);
  return unread;
}

/** Glass bell for the live map top bar (matches the map layers button). Opens Alerts. */
export function PortalAlertsBell({ className = '' }: { className?: string }) {
  const unread = useUnreadAlerts();
  const badge = unread > 9 ? '9+' : String(unread);
  return (
    <Link
      href="/portal/updates" data-tour="alerts"
      className={`bm__btn portal-alerts-bell ${className}`.trim()}
      aria-label={unread > 0 ? `Alerts, ${unread} unread` : 'Alerts'}
      title="Alerts"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 9a6 6 0 0 1 12 0c0 6.5 2 7.5 2 8.5H4c0-1 2-2 2-8.5" />
        <path d="M10 20.5a2 2 0 0 0 4 0" />
      </svg>
      {unread > 0 ? <span className="portal-alerts-bell__badge">{badge}</span> : null}
    </Link>
  );
}

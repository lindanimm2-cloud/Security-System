'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/** Portal pages that have an owner copy under /owner/p/... */
const COPIED = new Set([
  'more', 'settings', 'profile', 'updates', 'subscription', 'subscription/upgrade', 'billing', 'family',
  'medical', 'vehicles', 'home', 'home-security', 'incidents', 'security', 'contacts', 'safe-zones',
  'location', 'overview', 'protect', 'requests', 'messages',
  'bot', 'assistant', 'chat', 'emergency', 'evidence', 'family/chat', 'personal', 'communications', 'theft', 'documents', 'policies',
  'documents/terms/view', 'documents/privacy/view', 'documents/devices/view',
  'documents/membership/view', 'documents/home-installation/view', 'documents/vehicle-fitment/view', 'documents/emergency-protection/view',
  'documents/policies/view', 'documents/evidence/view',
]);

/** Map a client portal href to its owner equivalent (null = leave as is). */
export function ownerHref(href: string): string | null {
  if (!href.startsWith('/portal')) return null;
  const url = new URL(href, window.location.origin);
  const rest = url.pathname.replace(/^\/portal\/?/, '');
  const tail = url.search + url.hash;
  if (rest === 'live' || rest.startsWith('live/')) return `/owner/live${tail}`;
  if (rest === 'cameras') return `/owner/cameras${tail}`;
  if (rest === '' ) return `/owner/live${tail}`;
  if (COPIED.has(rest)) return `/owner/p/${rest}${tail}`;
  return null;
}

/**
 * Inside the owner section, keep navigation on /owner/... so the owner tab bar stays:
 * rewrites portal links in the DOM and catches client-side router.push/replace calls.
 */
export function OwnerLinkKeeper() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const rewriteDom = () => {
      document.querySelectorAll<HTMLAnchorElement>('.owner-personal a[href^="/portal"]').forEach((a) => {
        const raw = a.getAttribute('href') ?? '';
        const next = ownerHref(raw);
        if (next) {
          a.setAttribute('data-portal-href', raw);
          a.setAttribute('href', next);
        }
      });
    };
    rewriteDom();
    // Next <Link> navigates with its React href, not the rewritten DOM attribute,
    // so catch plain left clicks on portal links and route them to the owner copy.
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const a = (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || !a.closest('.owner-personal')) return;
      if (a.target && a.target !== '_self') return;
      const raw = a.getAttribute('data-portal-href') ?? a.getAttribute('href') ?? '';
      const next = raw.startsWith('/portal') ? ownerHref(raw) : null;
      if (!next) return;
      ev.preventDefault();
      ev.stopPropagation();
      router.push(next);
    };
    document.addEventListener('click', onClick, true);
    const mo = new MutationObserver(rewriteDom);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });

    const r = router as unknown as { push: (h: string, o?: unknown) => void; replace: (h: string, o?: unknown) => void };
    const origPush = r.push;
    const origReplace = r.replace;
    r.push = function (h: string, o?: unknown) {
      return origPush.call(router, (typeof h === 'string' && ownerHref(h)) || h, o);
    };
    r.replace = function (h: string, o?: unknown) {
      return origReplace.call(router, (typeof h === 'string' && ownerHref(h)) || h, o);
    };
    return () => {
      mo.disconnect();
      document.removeEventListener('click', onClick, true);
      r.push = origPush;
      r.replace = origReplace;
    };
  }, [router, pathname]);
  return null;
}

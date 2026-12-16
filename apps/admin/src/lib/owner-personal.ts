import { getSession, login } from '@/lib/auth';
import { isDemoMode } from '@/lib/demo/is-demo-mode';
import { DEMO_PASSWORD } from '@/lib/demo/users';

/** Demo owner account (admin portal) and the owner's own personal-section profile (client portal session). */
export const OWNER_DEMO_EMAIL = 'owner@demo.local';
export const OWNER_HOME_ALIAS = '7 Protea Lane, Hillview Estate';


/**
 * The Control Panel demo login is an admin profile, not the owner: it gets the plain
 * control room (no owner tab bar, no SOS/panic, no personal owner section).
 */
export const CONTROL_PANEL_DEMO_EMAIL = 'admin@demo.local';

/** Only the OWNER role may use the owner phone tab bar, SOS/panic and the personal owner section. */
export function isOwnerRole(role: string | null | undefined): boolean {
  return String(role ?? '').toUpperCase() === 'OWNER';
}

export function isOwnerAccount(user: { role?: string | null; email?: string | null } | null | undefined): boolean {
  if (!user || !isOwnerRole(user.role)) return false;
  return String(user.email ?? '').toLowerCase() !== CONTROL_PANEL_DEMO_EMAIL;
}

export function isOwnerAdminSession(): boolean {
  const s = getSession('admin');
  return Boolean(s && isOwnerAccount(s.user));
}

/** True when the client-portal session in this tab is the owner's own personal profile. */
export function isOwnerPersonalProfile(): boolean {
  if (typeof window === 'undefined' || !isDemoMode()) return false;
  const c = getSession('client');
  return Boolean(c && c.user.email?.toLowerCase() === OWNER_DEMO_EMAIL && isOwnerAdminSession());
}

/** Home alias for the current personal section: the owner's own home when in the owner profile. */
export function personalHomeAlias(clientAlias: string): string {
  return isOwnerPersonalProfile() ? OWNER_HOME_ALIAS : clientAlias;
}

/**
 * Demo mode: the owner's personal section reuses the client portal, which reads the
 * client session. Open the owner's OWN demo profile session (Demo Owner, role OWNER)
 * rather than piggybacking on the demo client. A client session that belongs to a
 * different account is swapped for the owner profile while inside the owner section.
 */
export async function ensureOwnerClientSession(): Promise<boolean> {
  if (!isOwnerAdminSession()) return Boolean(getSession('client'));
  if (!isDemoMode()) return Boolean(getSession('client'));
  const current = getSession('client');
  if (current && current.user.email?.toLowerCase() === OWNER_DEMO_EMAIL) return true;
  try {
    await login('client', OWNER_DEMO_EMAIL, DEMO_PASSWORD, 'demo', { authSource: 'portal' });
    return Boolean(getSession('client'));
  } catch {
    return Boolean(getSession('client'));
  }
}

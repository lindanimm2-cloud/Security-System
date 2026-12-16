import { getSession, login } from '@/lib/auth';
import { isDemoMode } from '@/lib/demo/is-demo-mode';

/** Owner/admin roles allowed to use the personal owner section. */
export function isOwnerRole(role: string | null | undefined): boolean {
  const r = String(role ?? '').toUpperCase();
  return r === 'OWNER' || r === 'ADMIN';
}

export function isOwnerAdminSession(): boolean {
  const s = getSession('admin');
  return Boolean(s && isOwnerRole(s.user.role));
}

/**
 * Demo mode: the owner's personal section reuses the client portal, which reads the
 * client session. If the owner has no client session in this tab, open the demo
 * client session for them. Never replaces an existing client session.
 */
export async function ensureOwnerClientSession(): Promise<boolean> {
  if (getSession('client')) return true;
  if (!isDemoMode() || !isOwnerAdminSession()) return false;
  try {
    await login('client', 'client@demo.local', 'Nexus#Safe26', 'demo', { authSource: 'portal' });
    return Boolean(getSession('client'));
  } catch {
    return false;
  }
}

import { getSession } from '@/lib/auth';

/**
 * Client-side gating for control-room operational actions. The API remains the
 * authority (it re-checks the role); this only hides/disables controls the
 * signed-in operator is not allowed to use.
 */

const ASSIGN_ROLES = new Set([
  'OWNER',
  'SUPER_ADMIN',
  'TENANT_ADMIN',
  'ADMIN',
  'MANAGER',
  'SUPERVISOR',
  'DISPATCHER',
  'MEDICAL_DISPATCHER',
  'OPERATOR',
  'CONTROL_ROOM_OPERATOR',
]);

/** Remote immobilise / release is restricted to senior operators. */
const IMMOBILISE_ROLES = new Set(['OWNER', 'SUPER_ADMIN', 'TENANT_ADMIN', 'ADMIN', 'MANAGER', 'SUPERVISOR', 'DISPATCHER']);

export function currentOperatorRole(): string | null {
  return getSession('admin')?.user?.role?.toUpperCase() ?? null;
}

export function canAssignUnits(role = currentOperatorRole()): boolean {
  return role != null && ASSIGN_ROLES.has(role);
}

export function canSendVehicleCommands(role = currentOperatorRole()): boolean {
  return role != null && ASSIGN_ROLES.has(role);
}

export function canImmobilise(role = currentOperatorRole()): boolean {
  return role != null && IMMOBILISE_ROLES.has(role);
}

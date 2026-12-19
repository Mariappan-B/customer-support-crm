import type { UserRole } from '@prisma/client';

export const PERMISSIONS = [
  'dashboard:read',
  'customer:read',
  'customer:write',
  'customer:delete',
  'ticket:read',
  'ticket:create',
  'ticket:status',
  'ticket:assign',
  'agent:read',
  'agent:self:read',
  'user:manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type Role = UserRole;

/**
 * Single source of truth for role permissions. The API checks these
 * permissions on every protected route; the frontend only mirrors them for
 * navigation and never replaces server-side enforcement.
 */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: [
    'dashboard:read',
    'customer:read',
    'customer:write',
    'customer:delete',
    'ticket:read',
    'ticket:create',
    'ticket:status',
    'ticket:assign',
    'agent:read',
    'agent:self:read',
    'user:manage',
  ],
  USER: [
    'dashboard:read',
    'customer:read',
    'ticket:read',
    'ticket:create',
    'ticket:status',
    'agent:self:read',
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

import type { Prisma } from '@prisma/client';

const agentSummarySelect = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AgentSelect;

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  agentId: true,
  createdAt: true,
  updatedAt: true,
  agent: { select: agentSummarySelect },
} satisfies Prisma.UserSelect;

export const adminUserSelect = {
  ...publicUserSelect,
  inviteTokenHash: true,
  inviteExpiresAt: true,
} satisfies Prisma.UserSelect;

export type PublicUserRecord = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;
export type AdminUserRecord = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;

export function serializeAdminUser(user: AdminUserRecord) {
  const { inviteTokenHash, inviteExpiresAt, ...safe } = user;
  return {
    ...safe,
    invitePending: Boolean(inviteTokenHash && inviteExpiresAt && inviteExpiresAt > new Date()),
    inviteExpiresAt: inviteTokenHash ? inviteExpiresAt : null,
  };
}

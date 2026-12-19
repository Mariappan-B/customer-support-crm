import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { db } from '../db';
import { ApiError } from '../errors';
import type { userAgentUpdate, userQuery, userRoleUpdate, userStatusUpdate } from '../schemas';
import { adminUserSelect, serializeAdminUser } from './serialize';

const ADMIN_GUARD_LOCK = 'relay_user_admin_guard';

async function withAdminGuard<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return db.$transaction(async tx => {
    // Serialize role/status changes so two concurrent requests cannot remove
    // the last active administrator.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${ADMIN_GUARD_LOCK}))::text AS locked`;
    return operation(tx);
  });
}

async function getAdminUser(id: string, client: Pick<Prisma.TransactionClient, 'user'> = db) {
  const user = await client.user.findUnique({ where: { id }, select: adminUserSelect });
  if (!user) throw new ApiError(404, 'User not found');
  return user;
}

async function assertAnotherActiveAdmin(tx: Prisma.TransactionClient, targetId: string): Promise<void> {
  const others = await tx.user.count({
    where: { role: 'ADMIN', status: 'ACTIVE', id: { not: targetId } },
  });
  if (others === 0) {
    throw new ApiError(409, 'At least one active administrator must remain', 'LAST_ADMIN');
  }
}

export const userService = {
  async list(query: z.infer<typeof userQuery>) {
    const { page, limit, search, role, status } = query;
    const where: Prisma.UserWhereInput = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (role) where.role = role;
    if (status) where.status = status;
    const [users, total] = await db.$transaction([
      db.user.findMany({
        where,
        select: adminUserSelect,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      db.user.count({ where }),
    ]);
    return {
      items: users.map(serializeAdminUser),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  },

  async get(id: string) {
    return serializeAdminUser(await getAdminUser(id));
  },

  async updateStatus(actorId: string, targetId: string, input: z.infer<typeof userStatusUpdate>) {
    const { status } = input;
    return withAdminGuard(async tx => {
      const target = await getAdminUser(targetId, tx);
      if (target.id === actorId && status !== 'ACTIVE') {
        throw new ApiError(400, 'You cannot deactivate or reject your own account', 'SELF_LOCKOUT');
      }
      if (target.status === status) return serializeAdminUser(target);
      if (status === 'REJECTED' && target.status !== 'PENDING') {
        throw new ApiError(400, 'Only pending accounts can be rejected', 'INVALID_STATUS_TRANSITION');
      }
      if (status === 'DISABLED' && target.status !== 'ACTIVE') {
        throw new ApiError(400, 'Only active accounts can be disabled', 'INVALID_STATUS_TRANSITION');
      }
      if (target.role === 'ADMIN' && target.status === 'ACTIVE' && status !== 'ACTIVE') {
        await assertAnotherActiveAdmin(tx, target.id);
      }
      const updated = await tx.user.update({
        where: { id: target.id },
        data: {
          status,
          ...(status !== 'ACTIVE' ? { inviteTokenHash: null, inviteExpiresAt: null } : {}),
        },
        select: adminUserSelect,
      });
      if (status !== 'ACTIVE') {
        await tx.session.deleteMany({ where: { userId: target.id } });
      }
      return serializeAdminUser(updated);
    });
  },

  async updateRole(actorId: string, targetId: string, input: z.infer<typeof userRoleUpdate>) {
    const { role } = input;
    return withAdminGuard(async tx => {
      const target = await getAdminUser(targetId, tx);
      if (target.role === role) return serializeAdminUser(target);
      if (target.id === actorId) {
        throw new ApiError(400, 'You cannot change your own role', 'SELF_ROLE_CHANGE');
      }
      if (target.status !== 'ACTIVE') {
        throw new ApiError(400, 'Only active accounts can change role', 'INVALID_STATUS_TRANSITION');
      }
      if (target.role === 'ADMIN' && role === 'USER') {
        await assertAnotherActiveAdmin(tx, target.id);
      }
      const updated = await tx.user.update({
        where: { id: target.id },
        data: { role },
        select: adminUserSelect,
      });
      return serializeAdminUser(updated);
    });
  },

  async linkAgent(targetId: string, input: z.infer<typeof userAgentUpdate>) {
    const { agentId } = input;
    return withAdminGuard(async tx => {
      const target = await getAdminUser(targetId, tx);
      if (agentId) {
        if (target.role !== 'USER') {
          throw new ApiError(400, 'Only agent accounts can be linked to an agent', 'ROLE_NOT_AGENT');
        }
        const agent = await tx.agent.findUnique({ where: { id: agentId }, select: { id: true } });
        if (!agent) throw new ApiError(404, 'Agent not found');
        const linked = await tx.user.findFirst({
          where: { agentId, id: { not: target.id } },
          select: { id: true },
        });
        if (linked) {
          throw new ApiError(409, 'This agent is already linked to another account', 'AGENT_ALREADY_LINKED');
        }
      }
      try {
        const updated = await tx.user.update({
          where: { id: target.id },
          data: { agentId },
          select: adminUserSelect,
        });
        return serializeAdminUser(updated);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ApiError(409, 'This agent is already linked to another account', 'AGENT_ALREADY_LINKED');
        }
        throw error;
      }
    });
  },
};

import { Prisma } from '@prisma/client';
import { db } from '../db';
import { ApiError } from '../errors';
import type { z } from 'zod';
import type { acceptInviteSchema, changePasswordSchema, loginSchema, registerSchema } from '../schemas';
import { DEFAULT_SESSION_TTL_MS, INVITE_TTL_MS, REMEMBER_SESSION_TTL_MS } from './config';
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from './passwords';
import { adminUserSelect, publicUserSelect, type PublicUserRecord } from './serialize';
import { hashToken, newOpaqueToken } from './tokens';

const sessionWithUserSelect = {
  id: true,
  userId: true,
  csrfTokenHash: true,
  expiresAt: true,
  createdAt: true,
  user: { select: publicUserSelect },
} satisfies Prisma.SessionSelect;

export type SessionWithUser = Prisma.SessionGetPayload<{ select: typeof sessionWithUserSelect }>;

export type IssuedSession = {
  sessionToken: string;
  csrfToken: string;
  expiresAt: Date;
  maxAgeMs: number;
  rememberMe: boolean;
};

function generateSessionTokens(rememberMe: boolean): IssuedSession {
  const maxAgeMs = rememberMe ? REMEMBER_SESSION_TTL_MS : DEFAULT_SESSION_TTL_MS;
  return {
    sessionToken: newOpaqueToken(),
    csrfToken: newOpaqueToken(),
    expiresAt: new Date(Date.now() + maxAgeMs),
    maxAgeMs,
    rememberMe,
  };
}

export async function issueSession(userId: string, rememberMe: boolean): Promise<IssuedSession> {
  const issued = generateSessionTokens(rememberMe);
  await db.session.create({
    data: {
      userId,
      tokenHash: hashToken(issued.sessionToken),
      csrfTokenHash: hashToken(issued.csrfToken),
      expiresAt: issued.expiresAt,
    },
  });
  return issued;
}

export async function resolveSession(sessionToken: string): Promise<SessionWithUser | null> {
  if (!sessionToken) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(sessionToken) },
    select: sessionWithUserSelect,
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now() || session.user.status === 'REJECTED' || session.user.status === 'DISABLED') {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return session;
}

export async function revokeSession(sessionToken: string): Promise<void> {
  if (!sessionToken) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(sessionToken) } });
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}

export function sessionRememberPreference(session: Pick<SessionWithUser, 'createdAt' | 'expiresAt'>): boolean {
  return session.expiresAt.getTime() - session.createdAt.getTime() > 24 * 60 * 60 * 1000;
}

async function findPublicUser(id: string): Promise<PublicUserRecord> {
  const user = await db.user.findUnique({ where: { id }, select: publicUserSelect });
  if (!user) throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
  return user;
}

export const authService = {
  async register(input: z.infer<typeof registerSchema>) {
    const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (existing) throw new ApiError(409, 'An account with this email already exists', 'EMAIL_IN_USE');
    const passwordHash = await hashPassword(input.password);
    let user: PublicUserRecord;
    try {
      // Public registration always creates a plain USER in PENDING status.
      user = await db.user.create({
        data: { name: input.name, email: input.email, passwordHash, role: 'USER', status: 'PENDING' },
        select: publicUserSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ApiError(409, 'An account with this email already exists', 'EMAIL_IN_USE');
      }
      throw error;
    }
    const session = await issueSession(user.id, false);
    return { user, session };
  },

  async login(input: z.infer<typeof loginSchema>) {
    const candidate = await db.user.findUnique({
      where: { email: input.email },
      select: { id: true, passwordHash: true, status: true },
    });
    const valid = await verifyPassword(input.password, candidate?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!candidate || !valid || candidate.status === 'REJECTED' || candidate.status === 'DISABLED') {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }
    const user = await findPublicUser(candidate.id);
    const session = await issueSession(user.id, input.rememberMe);
    return { user, session };
  },

  async changePassword(userId: string, input: z.infer<typeof changePasswordSchema>) {
    const candidate = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
    if (!candidate) throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
    if (!await verifyPassword(input.currentPassword, candidate.passwordHash)) {
      throw new ApiError(400, 'Current password is incorrect', 'INVALID_PASSWORD');
    }
    if (await verifyPassword(input.newPassword, candidate.passwordHash)) {
      throw new ApiError(400, 'New password must be different from your current password', 'PASSWORD_REUSE');
    }
    const passwordHash = await hashPassword(input.newPassword);
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { passwordHash } }),
      db.session.deleteMany({ where: { userId } }),
    ]);
    const user = await findPublicUser(userId);
    return user;
  },

  async acceptInvite(input: z.infer<typeof acceptInviteSchema>) {
    const tokenHash = hashToken(input.token);
    const invited = await db.user.findUnique({
      where: { inviteTokenHash: tokenHash },
      select: { id: true, email: true, status: true, inviteExpiresAt: true },
    });
    if (!invited || !invited.inviteExpiresAt || invited.inviteExpiresAt.getTime() <= Date.now()
      || (invited.status !== 'PENDING' && invited.status !== 'ACTIVE')) {
      throw new ApiError(400, 'This invitation is invalid or has expired', 'INVITE_INVALID');
    }
    const passwordHash = await hashPassword(input.password);
    const updated = await db.user.updateMany({
      where: { id: invited.id, inviteTokenHash: tokenHash },
      data: { passwordHash, status: 'ACTIVE', inviteTokenHash: null, inviteExpiresAt: null },
    });
    if (updated.count !== 1) {
      throw new ApiError(400, 'This invitation is invalid or has expired', 'INVITE_INVALID');
    }
    return { email: invited.email };
  },
};

export async function inviteUser(input: { name: string; email: string; agentId?: string | null }) {
  const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new ApiError(409, 'An account with this email already exists', 'EMAIL_IN_USE');
  if (input.agentId) {
    const agent = await db.agent.findUnique({ where: { id: input.agentId }, select: { id: true } });
    if (!agent) throw new ApiError(404, 'Agent not found');
    const linked = await db.user.findUnique({ where: { agentId: input.agentId }, select: { id: true } });
    if (linked) throw new ApiError(409, 'This agent is already linked to another account', 'AGENT_ALREADY_LINKED');
  }
  const inviteToken = newOpaqueToken();
  const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);
  // An unguessable random password is stored until the invitee sets their own.
  const passwordHash = await hashPassword(newOpaqueToken());
  try {
    const user = await db.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'USER',
        status: 'PENDING',
        agentId: input.agentId ?? null,
        inviteTokenHash: hashToken(inviteToken),
        inviteExpiresAt,
      },
      select: adminUserSelect,
    });
    return { user, inviteToken, inviteExpiresAt };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = String(error.meta?.target ?? '');
      if (target.includes('agentId')) throw new ApiError(409, 'This agent is already linked to another account', 'AGENT_ALREADY_LINKED');
      throw new ApiError(409, 'An account with this email already exists', 'EMAIL_IN_USE');
    }
    throw error;
  }
}

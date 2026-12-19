import { z } from 'zod';
import { db } from '../db';
import { passwordSchema } from '../schemas';
import { hashPassword } from './passwords';

const BOOTSTRAP_LOCK = 'relay_bootstrap_admin';

const envSchema = z.object({
  ADMIN_NAME: z.string().trim().min(1).max(150),
  ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  ADMIN_PASSWORD: passwordSchema,
});

export type BootstrapResult =
  | { created: false; reason: 'not_configured' | 'admin_exists' }
  | { created: true; id: string; email: string };

/**
 * Provisions exactly one initial administrator from environment variables.
 * Once any ADMIN exists this function is a no-op, so bootstrap credentials can
 * never be reused to create additional administrators.
 */
export async function ensureBootstrapAdmin(): Promise<BootstrapResult> {
  const rawEmail = process.env.ADMIN_EMAIL?.trim();
  const rawPassword = process.env.ADMIN_PASSWORD;
  if (!rawEmail || !rawPassword) return { created: false, reason: 'not_configured' };

  const parsed = envSchema.safeParse({
    ADMIN_NAME: process.env.ADMIN_NAME?.trim() || 'Administrator',
    ADMIN_EMAIL: rawEmail,
    ADMIN_PASSWORD: rawPassword,
  });
  if (!parsed.success) {
    const problems = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid administrator bootstrap environment (${problems})`);
  }

  const { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = parsed.data;
  const passwordHash = await hashPassword(password);

  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${BOOTSTRAP_LOCK}))::text AS locked`;
    const existingAdmin = await tx.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } });
    if (existingAdmin) return { created: false, reason: 'admin_exists' } as const;

    const emailTaken = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (emailTaken) {
      throw new Error('Cannot bootstrap administrator: ADMIN_EMAIL already belongs to an existing account.');
    }

    const user = await tx.user.create({
      data: { name, email, passwordHash, role: 'ADMIN', status: 'ACTIVE' },
      select: { id: true, email: true },
    });
    return { created: true, id: user.id, email: user.email } as const;
  });
}

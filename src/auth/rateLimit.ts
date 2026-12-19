import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Request, Response } from 'express';

function envLimit(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function ipKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? '127.0.0.1');
}

function emailKey(req: Request): string {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
}

function tooMany(_req: Request, res: Response): void {
  res.status(429).json({ error: 'Too many attempts. Please try again later.', code: 'RATE_LIMITED' });
}

const base = {
  standardHeaders: 'draft-8' as const,
  legacyHeaders: false,
  handler: tooMany,
};

export const loginLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: envLimit('LOGIN_RATE_LIMIT_MAX', 10),
  skipSuccessfulRequests: true,
  keyGenerator: req => `${ipKey(req)}:${emailKey(req)}`,
});

export const registerLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: envLimit('REGISTER_RATE_LIMIT_MAX', 10),
  keyGenerator: req => `${ipKey(req)}:${emailKey(req)}`,
});

export const inviteAcceptLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: envLimit('INVITE_RATE_LIMIT_MAX', 10),
  keyGenerator: req => ipKey(req),
});

export const changePasswordLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: envLimit('CHANGE_PASSWORD_RATE_LIMIT_MAX', 10),
  keyGenerator: req => req.auth?.user.id ?? ipKey(req),
});

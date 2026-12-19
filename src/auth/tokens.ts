import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { CSRF_COOKIE, SESSION_COOKIE, useSecureCookies } from './config';

export const newOpaqueToken = () => randomBytes(32).toString('base64url');

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (!name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      cookies[name] = decodeURIComponent(raw);
    } catch {
      cookies[name] = raw;
    }
  }
  return cookies;
}

export function readCookie(req: Request, name: string): string | undefined {
  return parseCookies(req.headers.cookie)[name];
}

type CookieOptions = { maxAgeMs: number; csrfToken: string; sessionToken: string };

export function setSessionCookies(req: Request, res: Response, options: CookieOptions): void {
  const secure = useSecureCookies(req);
  const base = { secure, sameSite: 'lax' as const, path: '/', maxAge: options.maxAgeMs };
  res.cookie(SESSION_COOKIE, options.sessionToken, { ...base, httpOnly: true });
  // Readable double-submit companion cookie. It is useless without the
  // matching server-side session and must be echoed in X-CSRF-Token.
  res.cookie(CSRF_COOKIE, options.csrfToken, { ...base, httpOnly: false });
}

export function clearSessionCookies(req: Request, res: Response): void {
  const secure = useSecureCookies(req);
  const base = { secure, sameSite: 'lax' as const, path: '/' };
  res.clearCookie(SESSION_COOKIE, { ...base, httpOnly: true });
  res.clearCookie(CSRF_COOKIE, { ...base, httpOnly: false });
}

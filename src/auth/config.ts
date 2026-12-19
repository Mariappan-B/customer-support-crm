import type { Request } from 'express';

export const SESSION_COOKIE = 'relay_session';
export const CSRF_COOKIE = 'relay_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

const PRODUCTION_FRONTEND_ORIGIN = 'https://customer-support-crm-frontend.vercel.app';
const LOCAL_FRONTEND_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Browser origins allowed to call the API with credentials. In production the
 * frontend is served from Vercel and reaches the API through its same-origin
 * proxy, but the allow-list also covers direct credentialed requests from the
 * deployed frontend origin and any extra origins configured by operators.
 */
export function frontendOrigins(): string[] {
  const configured = (process.env.FRONTEND_ORIGINS ?? '')
    .split(',')
    .map(value => normalizeOrigin(value.trim()))
    .filter((value): value is string => value !== null);
  const defaults = process.env.NODE_ENV === 'production'
    ? [PRODUCTION_FRONTEND_ORIGIN]
    : [PRODUCTION_FRONTEND_ORIGIN, ...LOCAL_FRONTEND_ORIGINS];
  return [...new Set([...defaults, ...configured])];
}

export function isAllowedOrigin(origin: string, req?: Request): boolean {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (frontendOrigins().includes(normalized)) return true;
  if (!req) return false;
  try {
    const originHost = new URL(normalized).host;
    const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || req.get('host');
    return Boolean(host && originHost === host);
  } catch {
    return false;
  }
}

export function useSecureCookies(req: Request): boolean {
  const setting = process.env.COOKIE_SECURE;
  if (setting === 'true') return true;
  if (setting === 'false') return false;
  return process.env.NODE_ENV === 'production' || req.secure;
}

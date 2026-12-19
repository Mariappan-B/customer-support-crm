import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ApiError } from '../errors';
import { CSRF_HEADER, SESSION_COOKIE, isAllowedOrigin } from './config';
import { hasPermission, type Permission } from './permissions';
import { resolveSession } from './service';
import { hashToken, readCookie, safeEqualHex } from './tokens';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function forwardError(next: NextFunction, error: unknown): void {
  next(error);
}

/** Reads the HttpOnly session cookie once per request and attaches safe user data. */
export async function attachAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = readCookie(req, SESSION_COOKIE);
    if (!token) return next();
    const session = await resolveSession(token);
    if (session) req.auth = { user: session.user, session };
    next();
  } catch (error) {
    forwardError(next, error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(new ApiError(401, 'Authentication required', 'UNAUTHENTICATED'));
  next();
}

export function requireActive(req: Request, _res: Response, next: NextFunction): void {
  const user = req.auth?.user;
  if (!user) return next(new ApiError(401, 'Authentication required', 'UNAUTHENTICATED'));
  if (user.status === 'PENDING') {
    return next(new ApiError(403, 'Your account is pending administrator approval', 'ACCOUNT_PENDING'));
  }
  if (user.status === 'REJECTED') {
    return next(new ApiError(403, 'Your account was rejected by an administrator', 'ACCOUNT_REJECTED'));
  }
  if (user.status === 'DISABLED') {
    return next(new ApiError(403, 'Your account has been disabled', 'ACCOUNT_DISABLED'));
  }
  next();
}

/** Synchronizer-token CSRF check for cookie-authenticated state-changing requests. */
export function enforceCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method) || !req.auth) return next();
  const provided = req.get(CSRF_HEADER);
  if (!provided || !safeEqualHex(hashToken(provided), req.auth.session.csrfTokenHash)) {
    return next(new ApiError(403, 'Invalid or missing CSRF token', 'CSRF_INVALID'));
  }
  next();
}

export function requirePermission(...permissions: Permission[]): RequestHandler {
  return (req, _res, next) => {
    const user = req.auth?.user;
    if (!user) return next(new ApiError(401, 'Authentication required', 'UNAUTHENTICATED'));
    if (user.status !== 'ACTIVE') return requireActive(req, _res, next);
    if (!permissions.some(permission => hasPermission(user.role, permission))) {
      return next(new ApiError(403, 'You do not have permission to perform this action', 'FORBIDDEN'));
    }
    next();
  };
}

/** Auth + active account + CSRF (for unsafe methods) + permission checks. */
export function protect(...permissions: Permission[]): RequestHandler[] {
  return [requireAuth, requireActive, enforceCsrf, requirePermission(...permissions)];
}

/** Reject browser state-changing requests that arrive from an untrusted origin. */
export function originGuard(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !isAllowedOrigin(origin, req)) {
    return next(new ApiError(403, 'Request origin not allowed', 'ORIGIN_NOT_ALLOWED'));
  }
  next();
}

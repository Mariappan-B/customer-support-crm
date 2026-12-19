import type { Request, Response } from 'express';
import * as schemas from '../schemas';
import { authService, issueSession, revokeSession, sessionRememberPreference } from './service';
import { SESSION_COOKIE } from './config';
import { clearSessionCookies, readCookie, setSessionCookies } from './tokens';

export const authController = {
  async register(req: Request, res: Response) {
    const data = schemas.registerSchema.parse(req.body);
    const { user, session } = await authService.register(data);
    setSessionCookies(req, res, {
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      maxAgeMs: session.maxAgeMs,
    });
    res.status(201).json({
      user,
      csrfToken: session.csrfToken,
      message: 'Account created. An administrator must approve your account before you can access the workspace.',
    });
  },

  async login(req: Request, res: Response) {
    const data = schemas.loginSchema.parse(req.body);
    const { user, session } = await authService.login(data);
    setSessionCookies(req, res, {
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      maxAgeMs: session.maxAgeMs,
    });
    res.json({ user, csrfToken: session.csrfToken });
  },

  async logout(req: Request, res: Response) {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await revokeSession(token);
    clearSessionCookies(req, res);
    res.json({ success: true });
  },

  async me(req: Request, res: Response) {
    const auth = req.auth!;
    res.json({
      user: auth.user,
      session: { expiresAt: auth.session.expiresAt, createdAt: auth.session.createdAt },
    });
  },

  async changePassword(req: Request, res: Response) {
    const data = schemas.changePasswordSchema.parse(req.body);
    const auth = req.auth!;
    const remember = sessionRememberPreference(auth.session);
    const user = await authService.changePassword(auth.user.id, data);
    // All sessions were revoked; rotate credentials and issue a fresh one.
    const session = await issueSession(user.id, remember);
    setSessionCookies(req, res, {
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      maxAgeMs: session.maxAgeMs,
    });
    res.json({
      user,
      csrfToken: session.csrfToken,
      message: 'Password updated. Other sessions have been signed out.',
    });
  },

  async acceptInvite(req: Request, res: Response) {
    const data = schemas.acceptInviteSchema.parse(req.body);
    const result = await authService.acceptInvite(data);
    res.json({ message: 'Invitation accepted. You can now sign in.', email: result.email });
  },
};

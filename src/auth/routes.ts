import { Router } from 'express';
import { authController } from './controllers';
import { enforceCsrf, requireAuth } from './middleware';
import { changePasswordLimiter, inviteAcceptLimiter, loginLimiter, registerLimiter } from './rateLimit';

export const authRouter = Router();

authRouter.post('/register', registerLimiter, authController.register);
authRouter.post('/login', loginLimiter, authController.login);
authRouter.post('/logout', enforceCsrf, authController.logout);
authRouter.get('/me', requireAuth, authController.me);
authRouter.post('/change-password', requireAuth, enforceCsrf, changePasswordLimiter, authController.changePassword);
authRouter.post('/accept-invite', inviteAcceptLimiter, authController.acceptInvite);

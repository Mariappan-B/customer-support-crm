import type { SessionWithUser } from '../auth/service';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        user: SessionWithUser['user'];
        session: SessionWithUser;
      };
    }
  }
}

export {};

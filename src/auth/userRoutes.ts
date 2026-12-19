import { Router } from 'express';
import { enforceCsrf, requireActive, requireAuth, requirePermission } from './middleware';
import { userController } from './userController';

export const userRouter = Router();

userRouter.use(requireAuth, requireActive, enforceCsrf, requirePermission('user:manage'));
userRouter.get('/', userController.list);
userRouter.post('/invite', userController.invite);
userRouter.get('/:id', userController.get);
userRouter.patch('/:id/status', userController.status);
userRouter.patch('/:id/role', userController.role);
userRouter.patch('/:id/agent', userController.agent);

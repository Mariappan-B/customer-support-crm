import { Router } from 'express';
import { agentListController, customerController, dashboardController, ticketController } from './controllers';
import { db } from './db';
import { protect } from './auth/middleware';
import { authRouter } from './auth/routes';
import { userRouter } from './auth/userRoutes';

export const api = Router();

api.get('/health', async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'unavailable', database: 'unavailable' });
  }
});

api.get('/', (_req, res) => {
  res.json({
    name: 'Customer Support CRM API',
    endpoints: {
      auth: '/api/auth',
      customers: '/api/customers',
      tickets: '/api/tickets',
      agents: '/api/agents',
      dashboard: '/api/dashboard',
      users: '/api/users',
    },
  });
});

api.use('/auth', authRouter);
api.use('/users', userRouter);

api.post('/customers', ...protect('customer:write'), customerController.create);
api.get('/customers', ...protect('customer:read'), customerController.list);
api.get('/customers/:id', ...protect('customer:read'), customerController.get);
api.patch('/customers/:id', ...protect('customer:write'), customerController.update);
api.delete('/customers/:id', ...protect('customer:delete'), customerController.remove);

api.post('/tickets', ...protect('ticket:create'), ticketController.create);
api.get('/tickets', ...protect('ticket:read'), ticketController.list);
api.get('/tickets/:id', ...protect('ticket:read'), ticketController.get);
api.patch('/tickets/:id/status', ...protect('ticket:status'), ticketController.status);
api.patch('/tickets/:id/assignment', ...protect('ticket:assign'), ticketController.assign);

api.get('/agents', ...protect('agent:read'), agentListController);
api.get('/dashboard', ...protect('dashboard:read'), dashboardController);

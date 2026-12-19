import { Router } from 'express';
import { agentListController, customerController, dashboardController, ticketController } from './controllers';
import { db } from './db';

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
      customers: '/api/customers',
      tickets: '/api/tickets',
      agents: '/api/agents',
      dashboard: '/api/dashboard',
    },
  });
});
api.post('/customers', customerController.create);
api.get('/customers', customerController.list);
api.get('/customers/:id', customerController.get);
api.patch('/customers/:id', customerController.update);
api.post('/tickets', ticketController.create);
api.get('/tickets', ticketController.list);
api.get('/tickets/:id', ticketController.get);
api.patch('/tickets/:id/status', ticketController.status);
api.patch('/tickets/:id/assignment', ticketController.assign);
api.get('/agents', agentListController);
api.get('/dashboard', dashboardController);

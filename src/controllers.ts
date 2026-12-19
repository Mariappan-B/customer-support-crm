import type { Request, Response } from 'express';
import { customers } from './services/customers';
import { tickets } from './services/tickets';
import { dashboard } from './services/dashboard';
import { db } from './db';
import { ApiError } from './errors';
import * as schemas from './schemas';

const id = (req: Request) => schemas.idSchema.parse(req.params.id);

export const customerController = {
  async create(req: Request, res: Response) { res.status(201).json(await customers.create(schemas.customerCreate.parse(req.body))); },
  async list(_req: Request, res: Response) { res.json(await customers.list()); },
  async get(req: Request, res: Response) { res.json(await customers.get(id(req))); },
  async update(req: Request, res: Response) { res.json(await customers.update(id(req), schemas.customerUpdate.parse(req.body))); },
  async remove(req: Request, res: Response) { res.json(await customers.remove(id(req))); },
};

export const ticketController = {
  async create(req: Request, res: Response) {
    const data = schemas.ticketCreate.parse(req.body);
    if (req.auth?.user.role !== 'ADMIN' && data.agentId) {
      throw new ApiError(403, 'Only administrators can assign tickets', 'FORBIDDEN');
    }
    res.status(201).json(await tickets.create(data));
  },
  async list(req: Request, res: Response) { res.json(await tickets.list(schemas.ticketQuery.parse(req.query))); },
  async get(req: Request, res: Response) { res.json(await tickets.get(id(req))); },
  async status(req: Request, res: Response) { res.json(await tickets.updateStatus(id(req), schemas.ticketStatus.parse(req.body).status)); },
  async assign(req: Request, res: Response) { res.json(await tickets.assign(id(req), schemas.ticketAssignment.parse(req.body).agentId)); },
};

export async function dashboardController(req: Request, res: Response) {
  res.json(await dashboard(req.auth!.user.role));
}

export async function agentListController(_req: Request, res: Response) {
  res.json(await db.agent.findMany({
    orderBy: { name: 'asc' },
    include: {
      user: { select: { id: true, name: true, email: true, role: true, status: true } },
    },
  }));
}

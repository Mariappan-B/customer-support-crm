import type { Request, Response } from 'express';
import { customers } from './services/customers';
import { tickets } from './services/tickets';
import { dashboard } from './services/dashboard';
import { db } from './db';
import * as schemas from './schemas';

const id = (req: Request) => schemas.idSchema.parse(req.params.id);

export const customerController = {
  async create(req: Request, res: Response) { res.status(201).json(await customers.create(schemas.customerCreate.parse(req.body))); },
  async list(_req: Request, res: Response) { res.json(await customers.list()); },
  async get(req: Request, res: Response) { res.json(await customers.get(id(req))); },
  async update(req: Request, res: Response) { res.json(await customers.update(id(req), schemas.customerUpdate.parse(req.body))); },
};

export const ticketController = {
  async create(req: Request, res: Response) { res.status(201).json(await tickets.create(schemas.ticketCreate.parse(req.body))); },
  async list(req: Request, res: Response) { res.json(await tickets.list(schemas.ticketQuery.parse(req.query))); },
  async get(req: Request, res: Response) { res.json(await tickets.get(id(req))); },
  async status(req: Request, res: Response) { res.json(await tickets.updateStatus(id(req), schemas.ticketStatus.parse(req.body).status)); },
  async assign(req: Request, res: Response) { res.json(await tickets.assign(id(req), schemas.ticketAssignment.parse(req.body).agentId)); },
};

export async function dashboardController(_req: Request, res: Response) { res.json(await dashboard()); }
export async function agentListController(_req: Request, res: Response) {
  res.json(await db.agent.findMany({ orderBy: { name: 'asc' } }));
}

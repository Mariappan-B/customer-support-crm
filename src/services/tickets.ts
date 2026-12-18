import type { z } from 'zod';
import { db } from '../db';
import { ApiError } from '../errors';
import type { ticketCreate, ticketQuery, statuses } from '../schemas';

const include = { customer: true, agent: true } as const;

async function requireAgent(id: string) {
  if (!await db.agent.findUnique({ where: { id } })) throw new ApiError(404, 'Agent not found');
}

export const tickets = {
  async create(data: z.infer<typeof ticketCreate>) {
    if (!await db.customer.findUnique({ where: { id: data.customerId } })) throw new ApiError(404, 'Customer not found');
    if (data.agentId) await requireAgent(data.agentId);
    return db.ticket.create({ data, include });
  },
  async list(query: z.infer<typeof ticketQuery>) {
    const { page, limit, status } = query;
    const where = status ? { status } : {};
    const [items, total] = await db.$transaction([
      db.ticket.findMany({ where, include, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      db.ticket.count({ where }),
    ]);
    return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
  },
  async get(id: string) {
    const ticket = await db.ticket.findUnique({ where: { id }, include });
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    return ticket;
  },
  async updateStatus(id: string, status: (typeof statuses)[number]) {
    await this.get(id);
    return db.ticket.update({ where: { id }, data: { status }, include });
  },
  async assign(id: string, agentId: string | null) {
    await this.get(id);
    if (agentId) await requireAgent(agentId);
    return db.ticket.update({ where: { id }, data: { agentId }, include });
  },
};

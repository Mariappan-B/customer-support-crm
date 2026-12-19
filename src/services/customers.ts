import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { db } from '../db';
import { ApiError } from '../errors';
import type { customerCreate, customerUpdate } from '../schemas';

export const customers = {
  create: (data: z.infer<typeof customerCreate>) => db.customer.create({ data }),
  list: () => db.customer.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
  async get(id: string) {
    const customer = await db.customer.findUnique({ where: { id } });
    if (!customer) throw new ApiError(404, 'Customer not found');
    return customer;
  },
  async update(id: string, data: z.infer<typeof customerUpdate>) {
    await this.get(id);
    return db.customer.update({ where: { id }, data });
  },
  async remove(id: string) {
    await this.get(id);
    const ticketCount = await db.ticket.count({ where: { customerId: id } });
    if (ticketCount > 0) {
      throw new ApiError(409, 'Cannot delete a customer with existing tickets', 'CUSTOMER_HAS_TICKETS');
    }
    try {
      await db.customer.delete({ where: { id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ApiError(409, 'Cannot delete a customer with existing tickets', 'CUSTOMER_HAS_TICKETS');
      }
      throw error;
    }
    return { success: true };
  },
};

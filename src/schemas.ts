import { z } from 'zod';

export const idSchema = z.uuid();
const name = z.string().trim().min(1).max(150);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const phone = z.string().trim().min(1).max(40).nullable();
export const customerCreate = z.object({ name, email, phone: phone.optional() });
export const customerUpdate = customerCreate.partial().refine(value => Object.keys(value).length > 0, 'Provide at least one field');
export const statuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export const statusSchema = z.enum(statuses);
export const ticketCreate = z.object({
  customerId: idSchema,
  subject: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(10000),
  agentId: idSchema.optional(),
});
export const ticketStatus = z.object({ status: statusSchema });
export const ticketAssignment = z.object({ agentId: idSchema.nullable() });
export const ticketQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: statusSchema.optional(),
});

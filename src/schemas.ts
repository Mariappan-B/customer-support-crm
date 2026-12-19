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

export const roles = ['ADMIN', 'USER'] as const;
export const roleSchema = z.enum(roles);
export const accountStatuses = ['PENDING', 'ACTIVE', 'REJECTED', 'DISABLED'] as const;
export const accountStatusSchema = z.enum(accountStatuses);

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

// role and status are intentionally absent: unknown fields are stripped so a
// public registration can never request elevated privileges.
export const registerSchema = z.object({
  name,
  email,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional().default(false),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(20).max(200),
  password: passwordSchema,
});

export const inviteSchema = z.object({
  name,
  email,
  agentId: idSchema.nullable().optional(),
});

export const userQuery = z.object({
  search: z.string().trim().max(100).optional(),
  role: roleSchema.optional(),
  status: accountStatusSchema.optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const userStatusUpdate = z.object({
  status: z.enum(['ACTIVE', 'REJECTED', 'DISABLED']),
});

export const userRoleUpdate = z.object({ role: roleSchema });
export const userAgentUpdate = z.object({ agentId: idSchema.nullable() });

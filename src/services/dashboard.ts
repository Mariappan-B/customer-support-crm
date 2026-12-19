import type { UserRole } from '@prisma/client';
import { db } from '../db';

export async function dashboard(role?: UserRole) {
  const [totalCustomers, totalTickets, openTickets, inProgressTickets, resolvedTickets] = await db.$transaction([
    db.customer.count(), db.ticket.count(),
    db.ticket.count({ where: { status: 'OPEN' } }),
    db.ticket.count({ where: { status: 'IN_PROGRESS' } }),
    db.ticket.count({ where: { status: 'RESOLVED' } }),
  ]);
  const base = { totalCustomers, totalTickets, openTickets, inProgressTickets, resolvedTickets };
  if (role !== 'ADMIN') return base;
  const [totalAgents, totalUsers, pendingAccounts] = await db.$transaction([
    db.agent.count(),
    db.user.count(),
    db.user.count({ where: { status: 'PENDING' } }),
  ]);
  return { ...base, totalAgents, totalUsers, pendingAccounts };
}

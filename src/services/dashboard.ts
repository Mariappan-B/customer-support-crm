import { db } from '../db';

export async function dashboard() {
  const [totalCustomers, totalTickets, openTickets, inProgressTickets, resolvedTickets] = await db.$transaction([
    db.customer.count(), db.ticket.count(),
    db.ticket.count({ where: { status: 'OPEN' } }),
    db.ticket.count({ where: { status: 'IN_PROGRESS' } }),
    db.ticket.count({ where: { status: 'RESOLVED' } }),
  ]);
  return { totalCustomers, totalTickets, openTickets, inProgressTickets, resolvedTickets };
}

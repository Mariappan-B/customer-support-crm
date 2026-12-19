import 'dotenv/config';
import { db } from '../db';

/**
 * Read-only deployment/data-preservation check. It never writes to the database.
 */
async function main(): Promise<void> {
  const [customers, agents, tickets] = await Promise.all([
    db.customer.count(),
    db.agent.count(),
    db.ticket.count(),
  ]);
  const [integrity] = await db.$queryRaw<Array<{
    tickets_missing_customer: bigint;
    tickets_with_invalid_agent: bigint;
    duplicate_agent_links: bigint;
  }>>`
    SELECT
      (SELECT count(*) FROM "Ticket" t LEFT JOIN "Customer" c ON c.id = t."customerId" WHERE c.id IS NULL) AS tickets_missing_customer,
      (SELECT count(*) FROM "Ticket" t LEFT JOIN "Agent" a ON a.id = t."agentId" WHERE t."agentId" IS NOT NULL AND a.id IS NULL) AS tickets_with_invalid_agent,
      (SELECT count(*) FROM (SELECT "agentId" FROM "User" WHERE "agentId" IS NOT NULL GROUP BY "agentId" HAVING count(*) > 1) d) AS duplicate_agent_links
  `;
  const linkedAgentAccounts = await db.user.count({ where: { agentId: { not: null } } });
  const summary = {
    customers,
    agents,
    tickets,
    linkedAgentAccounts,
    ticketsMissingCustomer: Number(integrity.tickets_missing_customer),
    ticketsWithInvalidAgent: Number(integrity.tickets_with_invalid_agent),
    duplicateAgentLinks: Number(integrity.duplicate_agent_links),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (summary.ticketsMissingCustomer > 0 || summary.ticketsWithInvalidAgent > 0 || summary.duplicateAgentLinks > 0) {
    process.exitCode = 1;
  }
}

void main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : 'Data verification failed.');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

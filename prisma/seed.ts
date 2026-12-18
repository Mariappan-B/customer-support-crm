import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
async function seed() {
  const agent = await db.agent.upsert({ where: { email: 'alex@example.com' }, update: {}, create: { name: 'Alex Morgan', email: 'alex@example.com' } });
  await db.agent.upsert({ where: { email: 'sam@example.com' }, update: {}, create: { name: 'Sam Lee', email: 'sam@example.com' } });
  const customer = await db.customer.upsert({ where: { email: 'jordan@example.com' }, update: {}, create: { name: 'Jordan Taylor', email: 'jordan@example.com' } });
  const samples = [
    { id: '10000000-0000-4000-8000-000000000001', subject: 'Billing question', status: 'OPEN' as const },
    { id: '10000000-0000-4000-8000-000000000002', subject: 'Delivery update', status: 'IN_PROGRESS' as const },
    { id: '10000000-0000-4000-8000-000000000003', subject: 'Account details', status: 'RESOLVED' as const },
  ];
  for (const sample of samples) {
    await db.ticket.upsert({ where: { id: sample.id }, update: {}, create: { ...sample, description: 'Sample support request.', customerId: customer.id, agentId: agent.id } });
  }
}
seed().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());

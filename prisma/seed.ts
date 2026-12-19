import 'dotenv/config';
import { Prisma, PrismaClient, TicketStatus } from '@prisma/client';

const db = new PrismaClient();

const customerNames = [
  'Arun', 'Agalya', 'Bala', 'Bargavi', 'Dinesh', 'Divya', 'Gokul', 'Harini',
  'Karthik', 'Kavya', 'Lokesh', 'Meena', 'Naveen', 'Priya', 'Santhosh',
];
const agentNames = ['Suresh', 'Anitha', 'Praveen', 'Swetha', 'Vignesh'];
const subjects = [
  'Invoice clarification', 'Delivery update', 'Account details', 'Payment receipt',
  'Order tracking', 'Address correction', 'Subscription question', 'Return request',
  'Product availability', 'Refund status', 'Invoice copy', 'Delivery reschedule',
  'Order confirmation', 'Payment method update', 'Warranty question',
];
const statuses = [TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED];

// Stable IDs make repeat runs safe even if a demo record is edited later.
function sampleId(group: '2' | '3' | '4', index: number) {
  return `${group}0000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
}

async function seed() {
  const customers = customerNames.map((name, index) => db.customer.upsert({
    where: { id: sampleId('2', index) }, update: {},
    create: { id: sampleId('2', index), name, email: `${name.toLowerCase()}@gmail.com` },
  }));
  const agents = agentNames.map((name, index) => db.agent.upsert({
    where: { id: sampleId('3', index) }, update: {},
    create: { id: sampleId('3', index), name, email: `${name.toLowerCase()}@supportcrm.com` },
  }));
  const tickets = subjects.map((subject, index) => db.ticket.upsert({
    where: { id: sampleId('4', index) }, update: {},
    create: {
      id: sampleId('4', index), subject, description: `Customer request regarding ${subject.toLowerCase()}.`,
      status: statuses[index % statuses.length], customerId: sampleId('2', index),
      agentId: sampleId('3', index % agentNames.length),
    },
  }));

  // Existing records and ticket links are never updated or deleted by this seed.
  await db.$transaction([...customers, ...agents, ...tickets]);
}

seed().catch(error => {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    console.error('Seed cancelled because a sample email belongs to an existing record. No changes were committed.');
  } else {
    console.error(error);
  }
  process.exitCode = 1;
}).finally(() => db.$disconnect());

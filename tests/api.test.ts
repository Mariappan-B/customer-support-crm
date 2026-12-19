import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../src/db';
import { ApiClient, createUser, loginClient, newEmail, startTestServer } from './helpers';

let server: { base: string; close: () => Promise<void> };
let base: string;
let adminClient: ApiClient;
let userClient: ApiClient;
const customerIds: string[] = [];
const ticketIds: string[] = [];
const userIds: string[] = [];
const agentIds: string[] = [];
let baselineSnapshot: Awaited<ReturnType<typeof snapshot>>;

async function snapshot() {
  const [customers, agents, tickets] = await Promise.all([
    db.customer.findMany({ select: { id: true, name: true, email: true, phone: true }, orderBy: { id: 'asc' } }),
    db.agent.findMany({ select: { id: true, name: true, email: true }, orderBy: { id: 'asc' } }),
    db.ticket.findMany({
      select: { id: true, subject: true, description: true, status: true, customerId: true, agentId: true },
      orderBy: { id: 'asc' },
    }),
  ]);
  return { customers, agents, tickets };
}

before(async () => {
  baselineSnapshot = await snapshot();
  server = await startTestServer();
  base = server.base;

  const agentId = randomUUID();
  agentIds.push(agentId);
  await db.agent.create({ data: { id: agentId, name: 'Suresh', email: `agent-${randomUUID()}@example.com` } });

  const admin = await createUser({ role: 'ADMIN', status: 'ACTIVE', name: 'Admin Tester' });
  const regular = await createUser({ role: 'USER', status: 'ACTIVE', name: 'Agent Tester', agentId });
  userIds.push(admin.user.id, regular.user.id);
  adminClient = await loginClient(base, admin.email, admin.password);
  userClient = await loginClient(base, regular.email, regular.password);
});

after(async () => {
  if (server) await server.close();
  try {
    await db.ticket.deleteMany({ where: { id: { in: ticketIds } } });
    await db.customer.deleteMany({ where: { id: { in: customerIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.agent.deleteMany({ where: { id: { in: agentIds } } });
    const preserved = await snapshot();
    assert.deepEqual(preserved, baselineSnapshot, 'Existing CRM records and ticket relationships must remain unchanged');
  } finally {
    await db.$disconnect();
  }
});

test('public endpoints work and unauthenticated CRM requests are rejected', async () => {
  const anonymous = new ApiClient(base);
  const health = await anonymous.get('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.database, 'connected');

  const index = await anonymous.get('/');
  assert.equal(index.status, 200);
  assert.equal(index.data.endpoints.dashboard, '/api/dashboard');
  assert.equal(index.data.endpoints.auth, '/api/auth');
  assert.equal(index.data.endpoints.users, '/api/users');

  for (const path of ['/dashboard', '/customers', '/tickets', '/agents', '/users']) {
    const response = await anonymous.get(path);
    assert.equal(response.status, 401, `${path} must require authentication`);
    assert.equal(response.data.code, 'UNAUTHENTICATED');
  }
  assert.equal((await anonymous.get('/auth/me')).status, 401);
  assert.equal((await anonymous.post('/customers', { name: 'X', email: newEmail('anon') })).status, 401);

  const malformed = await fetch(`${base}/api/customers`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
  const oversized = await fetch(`${base}/api/customers`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x'.repeat(1_100_000) }),
  });
  assert.equal(oversized.status, 413);
});

test('authenticated customer, ticket and dashboard workflows enforce role permissions', async () => {
  const baseline = await adminClient.get('/dashboard');
  assert.equal(baseline.status, 200);
  const userDashboard = await userClient.get('/dashboard');
  assert.equal(userDashboard.status, 200);
  assert.equal(userDashboard.data.totalAgents, undefined);
  assert.equal(typeof userDashboard.data.totalTickets, 'number');
  assert.equal(typeof baseline.data.totalAgents, 'number');
  assert.equal(typeof baseline.data.totalUsers, 'number');

  const email = newEmail('customer');
  assert.equal((await adminClient.post('/customers', { name: '', email: 'bad' })).status, 400);

  // USER cannot create or edit customers.
  assert.equal((await userClient.post('/customers', { name: 'Blocked', email: newEmail('blocked') })).status, 403);

  const customer = await adminClient.post('/customers', { name: 'Arun', email: email.toUpperCase() });
  assert.equal(customer.status, 201);
  customerIds.push(customer.data.id);
  const customerId = customer.data.id as string;
  assert.equal(customer.data.email, email);
  assert.equal((await adminClient.post('/customers', { name: 'Duplicate', email })).status, 409);
  assert.equal((await userClient.get('/customers')).status, 200);
  assert.equal((await userClient.get(`/customers/${customerId}`)).status, 200);
  assert.equal((await userClient.patch(`/customers/${customerId}`, { name: 'No' })).status, 403);
  assert.equal((await userClient.delete(`/customers/${customerId}`)).status, 403);
  const updated = await adminClient.patch(`/customers/${customerId}`, { name: 'Karthik', phone: '555-0100' });
  assert.equal(updated.data.name, 'Karthik');
  assert.equal((await adminClient.patch(`/customers/${customerId}`, {})).status, 400);
  assert.equal((await adminClient.get('/customers/not-a-uuid')).status, 400);
  assert.equal((await adminClient.get(`/customers/${randomUUID()}`)).status, 404);
  assert.equal((await adminClient.post('/tickets', { customerId: randomUUID(), subject: 'Test', description: 'Test' })).status, 404);

  // USER ticket creation is unassigned and assignment is admin-only.
  const agentId = agentIds[0];
  assert.equal((await userClient.post('/tickets', { customerId, subject: 'Assign me', description: 'No', agentId })).status, 403);
  const userTicket = await userClient.post('/tickets', { customerId, subject: 'Question', description: 'Help requested' });
  assert.equal(userTicket.status, 201);
  assert.equal(userTicket.data.status, 'OPEN');
  assert.equal(userTicket.data.agent, null);
  ticketIds.push(userTicket.data.id);

  const ticket = await adminClient.post('/tickets', { customerId, subject: 'Admin ticket', description: 'Help requested' });
  assert.equal(ticket.status, 201);
  ticketIds.push(ticket.data.id);
  const ticketId = ticket.data.id as string;
  assert.equal(ticket.data.status, 'OPEN');
  assert.equal((await userClient.get(`/tickets/${ticketId}`)).data.customer.id, customerId);
  assert.equal((await adminClient.get('/tickets?status=INVALID')).status, 400);
  assert.equal((await adminClient.get('/tickets?page=0')).status, 400);
  assert.equal((await adminClient.patch(`/tickets/${ticketId}/status`, { status: 'INVALID' })).status, 400);

  // USER can update status but cannot assign tickets.
  assert.equal((await userClient.patch(`/tickets/${ticketId}/assignment`, { agentId })).status, 403);
  assert.equal((await adminClient.patch(`/tickets/${ticketId}/assignment`, { agentId: randomUUID() })).status, 404);
  assert.equal((await userClient.patch(`/tickets/${ticketId}/status`, { status: 'IN_PROGRESS' })).data.status, 'IN_PROGRESS');
  const assigned = await adminClient.patch(`/tickets/${ticketId}/assignment`, { agentId });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.data.agent.id, agentId);

  // Agent directory is admin-only and shows the linked account summary.
  assert.equal((await userClient.get('/agents')).status, 403);
  const agents = await adminClient.get('/agents');
  assert.equal(agents.status, 200);
  const linkedAgent = agents.data.find((agent: any) => agent.id === agentId);
  assert.ok(linkedAgent);
  assert.equal(linkedAgent.user.role, 'USER');
  assert.equal(linkedAgent.user.passwordHash, undefined);

  const list = await userClient.get('/tickets?status=IN_PROGRESS&page=1&limit=1');
  assert.equal(list.status, 200);
  assert.equal(list.data.items.length, 1);
  assert.equal(list.data.items[0].status, 'IN_PROGRESS');
  assert.ok(list.data.total >= 1);

  assert.equal((await userClient.patch(`/tickets/${ticketId}/status`, { status: 'RESOLVED' })).data.status, 'RESOLVED');
  assert.equal((await adminClient.patch(`/tickets/${ticketId}/assignment`, { agentId: null })).data.agent, null);
  assert.equal((await adminClient.get(`/tickets/${randomUUID()}`)).status, 404);

  // Customers with tickets cannot be deleted; empty customers can.
  const blockedDelete = await adminClient.delete(`/customers/${customerId}`);
  assert.equal(blockedDelete.status, 409);
  assert.equal(blockedDelete.data.code, 'CUSTOMER_HAS_TICKETS');
  const emptyCustomer = await adminClient.post('/customers', { name: 'Temporary', email: newEmail('temp') });
  assert.equal(emptyCustomer.status, 201);
  assert.equal((await adminClient.delete(`/customers/${emptyCustomer.data.id}`)).status, 200);
  assert.equal((await adminClient.get('/customers/not-a-uuid')).status, 400);

  const totals = await adminClient.get('/dashboard');
  assert.equal(totals.data.totalCustomers, baseline.data.totalCustomers + 1);
  assert.equal(totals.data.totalTickets, baseline.data.totalTickets + 2);
  assert.equal(totals.data.resolvedTickets, baseline.data.resolvedTickets + 1);
  assert.equal(totals.data.openTickets, baseline.data.openTickets + 1);
  assert.equal(totals.data.inProgressTickets, baseline.data.inProgressTickets);
  assert.equal((await adminClient.get('/unknown')).status, 404);
});

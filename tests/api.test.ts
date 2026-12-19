import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { app } from '../src/app';
import { db } from '../src/db';

let server: Server;
let base: string;
const customerIds: string[] = [];
const ticketIds: string[] = [];
const agentId = randomUUID();
const email = `test-${randomUUID()}@example.com`;

async function request(method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() as any };
}

before(async () => {
  await db.agent.create({ data: { id: agentId, name: 'Suresh', email: `agent-${randomUUID()}@example.com` } });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  try {
    await db.ticket.deleteMany({ where: { id: { in: ticketIds } } });
    await db.customer.deleteMany({ where: { id: { in: customerIds } } });
    await db.agent.deleteMany({ where: { id: agentId } });
  } finally { await db.$disconnect(); }
});

test('customer, ticket and dashboard workflows', async () => {
  const health = await request('GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.database, 'connected');
  const index = await request('GET', '/');
  assert.equal(index.status, 200);
  assert.equal(index.data.endpoints.dashboard, '/api/dashboard');
  const baseline = await request('GET', '/dashboard');
  assert.equal(baseline.status, 200);
  const malformed = await fetch(`${base}/api/customers`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
  const oversized = await fetch(`${base}/api/customers`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x'.repeat(1_100_000) }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await request('POST', '/customers', { name: '', email: 'bad' })).status, 400);
  const customer = await request('POST', '/customers', { name: 'Arun', email: email.toUpperCase() });
  assert.equal(customer.status, 201);
  customerIds.push(customer.data.id);
  const id = customer.data.id as string;
  assert.equal(customer.data.email, email);
  assert.equal((await request('POST', '/customers', { name: 'Duplicate', email })).status, 409);
  assert.equal((await request('GET', `/customers/${id}`)).status, 200);
  assert.ok((await request('GET', '/customers')).data.some((item: any) => item.id === id));
  const updated = await request('PATCH', `/customers/${id}`, { name: 'Karthik', phone: '555-0100' });
  assert.equal(updated.data.name, 'Karthik');
  assert.equal((await request('PATCH', `/customers/${id}`, {})).status, 400);
  assert.equal((await request('GET', '/customers/not-a-uuid')).status, 400);
  assert.equal((await request('GET', `/customers/${randomUUID()}`)).status, 404);
  assert.equal((await request('POST', '/tickets', { customerId: randomUUID(), subject: 'Test', description: 'Test' })).status, 404);
  const ticket = await request('POST', '/tickets', { customerId: id, subject: 'Question', description: 'Help requested' });
  assert.equal(ticket.status, 201);
  ticketIds.push(ticket.data.id);
  const ticketId = ticket.data.id as string;
  assert.equal(ticket.data.status, 'OPEN');
  assert.equal((await request('GET', `/tickets/${ticketId}`)).data.customer.id, id);
  assert.equal((await request('GET', '/tickets?status=INVALID')).status, 400);
  assert.equal((await request('GET', '/tickets?page=0')).status, 400);
  assert.equal((await request('PATCH', `/tickets/${ticketId}/status`, { status: 'INVALID' })).status, 400);
  assert.equal((await request('PATCH', `/tickets/${ticketId}/assignment`, { agentId: randomUUID() })).status, 404);
  assert.ok((await request('GET', '/agents')).data.some((agent: any) => agent.id === agentId));
  const assigned = await request('PATCH', `/tickets/${ticketId}/assignment`, { agentId });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.data.agent.id, agentId);
  const progress = await request('PATCH', `/tickets/${ticketId}/status`, { status: 'IN_PROGRESS' });
  assert.equal(progress.data.status, 'IN_PROGRESS');
  const list = await request('GET', '/tickets?status=IN_PROGRESS&page=1&limit=1');
  assert.equal(list.status, 200);
  assert.equal(list.data.items.length, 1);
  assert.equal(list.data.items[0].status, 'IN_PROGRESS');
  assert.ok(list.data.total >= 1);
  assert.equal((await request('PATCH', `/tickets/${ticketId}/status`, { status: 'RESOLVED' })).data.status, 'RESOLVED');
  assert.equal((await request('PATCH', `/tickets/${ticketId}/assignment`, { agentId: null })).data.agent, null);
  assert.equal((await request('GET', `/tickets/${randomUUID()}`)).status, 404);
  const totals = await request('GET', '/dashboard');
  assert.equal(totals.data.totalCustomers, baseline.data.totalCustomers + 1);
  assert.equal(totals.data.totalTickets, baseline.data.totalTickets + 1);
  assert.equal(totals.data.resolvedTickets, baseline.data.resolvedTickets + 1);
  assert.equal(totals.data.openTickets, baseline.data.openTickets);
  assert.equal(totals.data.inProgressTickets, baseline.data.inProgressTickets);
  assert.equal((await request('GET', '/unknown')).status, 404);
});

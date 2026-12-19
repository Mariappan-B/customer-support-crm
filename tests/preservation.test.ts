import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { db } from '../src/db';
import { ApiClient, createUser, loginClient, newEmail, startTestServer } from './helpers';

let server: { base: string; close: () => Promise<void> };
const createdUserIds: string[] = [];
const createdAgentIds: string[] = [];
let baseline: Awaited<ReturnType<typeof snapshot>>;

async function snapshot() {
  const [customers, agents, tickets, users] = await Promise.all([
    db.customer.findMany({ orderBy: { id: 'asc' } }),
    db.agent.findMany({ orderBy: { id: 'asc' } }),
    db.ticket.findMany({ orderBy: { id: 'asc' } }),
    db.user.findMany({
      select: { id: true, email: true, name: true, role: true, status: true, agentId: true },
      orderBy: { id: 'asc' },
    }),
  ]);
  return { customers, agents, tickets, users };
}

test('auth migration is additive and leaves existing tables untouched', () => {
  const migrationsDir = join(__dirname, '..', 'prisma', 'migrations');
  const name = readdirSync(migrationsDir).find(entry => entry.endsWith('_add_auth_users_sessions'));
  assert.ok(name, 'auth migration must exist');
  const sql = readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8');
  assert.match(sql, /CREATE TABLE "User"/);
  assert.match(sql, /CREATE TABLE "Session"/);
  assert.match(sql, /CREATE TYPE "UserRole" AS ENUM \('ADMIN', 'USER'\)/);
  assert.match(sql, /CREATE TYPE "UserStatus" AS ENUM \('PENDING', 'ACTIVE', 'REJECTED', 'DISABLED'\)/);
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE)\b/i);
  assert.doesNotMatch(sql, /\bDELETE\s+FROM\b/i);
  assert.doesNotMatch(sql, /ALTER TABLE "(Customer|Agent|Ticket)"/i);
  assert.doesNotMatch(sql, /UPDATE "(Customer|Agent|Ticket)"/i);
});

before(async () => {
  baseline = await snapshot();
  server = await startTestServer();
});

after(async () => {
  if (server) await server.close();
  try {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await db.agent.deleteMany({ where: { id: { in: createdAgentIds } } });
    const preserved = await snapshot();
    assert.deepEqual(preserved, baseline, 'Existing customers, agents, tickets, relationships and users must be preserved');
  } finally {
    await db.$disconnect();
  }
});

test('auth and account-linking operations do not modify existing CRM records', async () => {
  const admin = await createUser({ role: 'ADMIN', status: 'ACTIVE', name: 'Preservation Admin' });
  createdUserIds.push(admin.user.id);
  const adminClient = await loginClient(server.base, admin.email, admin.password);

  const email = newEmail('preserve');
  const registration = await new ApiClient(server.base).post('/auth/register', { name: 'Preserved User', email, password: 'PreservePass123' });
  assert.equal(registration.status, 201);
  const userId = registration.data.user.id as string;
  createdUserIds.push(userId);

  const agentId = randomUUID();
  createdAgentIds.push(agentId);
  await db.agent.create({ data: { id: agentId, name: 'Temporary Agent', email: `preserve-agent-${randomUUID()}@example.com` } });

  assert.equal((await adminClient.patch(`/users/${userId}/status`, { status: 'ACTIVE' })).status, 200);
  assert.equal((await adminClient.patch(`/users/${userId}/agent`, { agentId })).status, 200);
  assert.equal((await adminClient.get('/users?limit=100')).status, 200);
  assert.equal((await adminClient.get('/dashboard')).status, 200);
  assert.equal((await adminClient.get('/customers')).status, 200);
  assert.equal((await adminClient.get('/tickets?limit=100')).status, 200);
  assert.equal((await adminClient.get('/agents')).status, 200);
});

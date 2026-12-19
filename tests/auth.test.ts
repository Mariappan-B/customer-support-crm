import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../src/db';
import { ensureBootstrapAdmin } from '../src/auth/bootstrap';
import { verifyPassword } from '../src/auth/passwords';
import { ApiClient, createUser, loginClient, newEmail, startTestServer } from './helpers';

let server: { base: string; close: () => Promise<void> };
let base: string;
let admin: { user: { id: string; email: string }; email: string; password: string };
let adminClient: ApiClient;
const userIds: string[] = [];
const agentIds: string[] = [];
const customerIds: string[] = [];

async function registerPending(password = 'SecurePass123') {
  const client = new ApiClient(base);
  const email = newEmail('pending');
  const response = await client.post('/auth/register', { name: 'Pending Agent', email, password });
  assert.equal(response.status, 201);
  userIds.push(response.data.user.id);
  return { client, email, password, userId: response.data.user.id as string, response };
}

async function createTrackedUser(options: Parameters<typeof createUser>[0]) {
  const created = await createUser(options);
  userIds.push(created.user.id);
  return created;
}

before(async () => {
  server = await startTestServer();
  base = server.base;
  admin = await createUser({ role: 'ADMIN', status: 'ACTIVE', name: 'Root Admin' });
  userIds.push(admin.user.id);
  adminClient = await loginClient(base, admin.email, admin.password);
});

after(async () => {
  if (server) await server.close();
  try {
    await db.customer.deleteMany({ where: { id: { in: customerIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.agent.deleteMany({ where: { id: { in: agentIds } } });
  } finally {
    await db.$disconnect();
  }
});

test('registration creates a pending USER, stores a bcrypt hash and blocks CRM access', async () => {
  const client = new ApiClient(base);
  const email = newEmail('signup');
  const response = await client.post('/auth/register', {
    name: 'New Agent',
    email: email.toUpperCase(),
    password: 'SecurePass123',
    role: 'ADMIN',
    status: 'ACTIVE',
    agentId: randomUUID(),
  });
  assert.equal(response.status, 201);
  const userId = response.data.user.id as string;
  userIds.push(userId);
  assert.equal(response.data.user.email, email);
  assert.equal(response.data.user.role, 'USER');
  assert.equal(response.data.user.status, 'PENDING');
  assert.equal(response.data.user.agentId, null);
  assert.equal(response.data.user.passwordHash, undefined);
  assert.equal(typeof response.data.csrfToken, 'string');
  assert.ok(!JSON.stringify(response.data).includes('passwordHash'));
  assert.ok(!JSON.stringify(response.data).includes('SecurePass123'));

  const setCookies = response.headers.getSetCookie();
  const sessionCookie = setCookies.find(cookie => cookie.startsWith('relay_session='));
  const csrfCookie = setCookies.find(cookie => cookie.startsWith('relay_csrf='));
  assert.ok(sessionCookie);
  assert.match(sessionCookie, /HttpOnly/i);
  assert.match(sessionCookie, /SameSite=Lax/i);
  assert.match(sessionCookie, /Path=\//i);
  assert.ok(csrfCookie);
  assert.doesNotMatch(csrfCookie, /HttpOnly/i);

  const stored = await db.user.findUniqueOrThrow({ where: { id: userId } });
  assert.notEqual(stored.passwordHash, 'SecurePass123');
  assert.match(stored.passwordHash, /^\$2[aby]\$/);
  assert.equal(stored.role, 'USER');
  assert.equal(stored.status, 'PENDING');
  assert.equal(stored.agentId, null);
  assert.equal(await verifyPassword('SecurePass123', stored.passwordHash), true);

  const duplicate = await new ApiClient(base).post('/auth/register', { name: 'Again', email, password: 'SecurePass123' });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.code, 'EMAIL_IN_USE');
  assert.equal(await db.user.count({ where: { email } }), 1);

  assert.equal((await new ApiClient(base).post('/auth/register', { name: 'Weak', email: newEmail('weak'), password: 'short' })).status, 400);
  assert.equal((await new ApiClient(base).post('/auth/register', { name: 'Bad', email: 'not-an-email', password: 'SecurePass123' })).status, 400);

  const me = await client.get('/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.user.id, userId);
  assert.equal(me.data.user.status, 'PENDING');

  // Session restoration on a fresh client using only the stored cookie.
  const restored = await fetch(`${base}/api/auth/me`, { headers: { cookie: client.cookieHeader() } });
  assert.equal(restored.status, 200);
  assert.equal((await restored.json()).user.id, userId);

  for (const path of ['/dashboard', '/customers', '/tickets', '/agents', '/users']) {
    const blocked = await client.get(path);
    assert.equal(blocked.status, 403, `pending user must be blocked from ${path}`);
    assert.equal(blocked.data.code, 'ACCOUNT_PENDING');
  }
  const blockedWrite = await client.post('/tickets', { customerId: randomUUID(), subject: 'No', description: 'No' });
  assert.equal(blockedWrite.status, 403);
  assert.equal(blockedWrite.data.code, 'ACCOUNT_PENDING');
});

test('login errors are generic, pending accounts can be approved and rejected, disabled accounts are blocked', async () => {
  const pending = await registerPending();
  const wrong = await new ApiClient(base).post('/auth/login', { email: pending.email, password: 'WrongPass123' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.error, 'Invalid email or password');
  const unknown = await new ApiClient(base).post('/auth/login', { email: newEmail('ghost'), password: 'WrongPass123' });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.data.error, wrong.data.error);

  const approved = await adminClient.patch(`/users/${pending.userId}/status`, { status: 'ACTIVE' });
  assert.equal(approved.status, 200);
  assert.equal(approved.data.status, 'ACTIVE');
  assert.equal((await pending.client.get('/dashboard')).status, 200);
  assert.equal((await pending.client.get('/customers')).status, 200);
  assert.equal((await pending.client.get('/tickets')).status, 200);
  assert.equal((await pending.client.get('/agents')).status, 403);
  assert.equal((await pending.client.get('/users')).status, 403);
  assert.equal((await pending.client.get(`/users/${admin.user.id}`)).status, 403);
  assert.equal((await pending.client.patch(`/users/${pending.userId}/role`, { role: 'ADMIN' })).status, 403);
  assert.equal((await pending.client.patch(`/users/${admin.user.id}/status`, { status: 'DISABLED' })).status, 403);
  const ownProfile = await pending.client.get('/auth/me');
  assert.equal(ownProfile.data.user.id, pending.userId);
  assert.ok(!JSON.stringify(ownProfile.data).includes(admin.email));

  const toReject = await registerPending();
  const rejected = await adminClient.patch(`/users/${toReject.userId}/status`, { status: 'REJECTED' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.status, 'REJECTED');
  assert.equal((await toReject.client.get('/auth/me')).status, 401);
  assert.equal((await toReject.client.get('/dashboard')).status, 401);
  assert.equal((await new ApiClient(base).post('/auth/login', { email: toReject.email, password: toReject.password })).status, 401);

  assert.equal((await adminClient.patch(`/users/${toReject.userId}/status`, { status: 'DISABLED' })).status, 400);
  const reactivated = await adminClient.patch(`/users/${toReject.userId}/status`, { status: 'ACTIVE' });
  assert.equal(reactivated.status, 200);
  const relogged = await loginClient(base, toReject.email, toReject.password);
  assert.equal((await relogged.get('/dashboard')).status, 200);

  // Reactivated account can be disabled, sessions are invalidated immediately.
  const disabled = await adminClient.patch(`/users/${toReject.userId}/status`, { status: 'DISABLED' });
  assert.equal(disabled.status, 200);
  assert.equal((await relogged.get('/dashboard')).status, 401);
  assert.equal((await new ApiClient(base).post('/auth/login', { email: toReject.email, password: toReject.password })).status, 401);
  assert.equal((await adminClient.patch(`/users/${toReject.userId}/status`, { status: 'ACTIVE' })).status, 200);
  assert.equal((await new ApiClient(base).post('/auth/login', { email: toReject.email, password: toReject.password })).status, 200);

  // Only pending accounts can be rejected; validation and missing records are handled.
  assert.equal((await adminClient.patch(`/users/${pending.userId}/status`, { status: 'REJECTED' })).status, 400);
  assert.equal((await adminClient.patch(`/users/${pending.userId}/status`, { status: 'PENDING' })).status, 400);
  assert.equal((await adminClient.patch(`/users/${randomUUID()}/status`, { status: 'ACTIVE' })).status, 404);
});

test('CSRF, origin checks, logout, session expiry and remember-me sessions work', async () => {
  const active = await createTrackedUser({ role: 'USER', status: 'ACTIVE' });

  const noCsrf = await adminClient.post('/customers', { name: 'No CSRF', email: newEmail('csrf') }, { csrf: false });
  assert.equal(noCsrf.status, 403);
  assert.equal(noCsrf.data.code, 'CSRF_INVALID');
  const badCsrf = await adminClient.post(
    '/customers',
    { name: 'Bad CSRF', email: newEmail('csrf') },
    { csrf: false, headers: { 'x-csrf-token': 'not-the-token' } },
  );
  assert.equal(badCsrf.status, 403);
  assert.equal(badCsrf.data.code, 'CSRF_INVALID');

  const created = await adminClient.post('/customers', { name: 'CSRF OK', email: newEmail('csrf') });
  assert.equal(created.status, 201);
  customerIds.push(created.data.id);
  assert.equal((await adminClient.delete(`/customers/${created.data.id}`)).status, 200);
  customerIds.pop();

  const badOrigin = await new ApiClient(base).post(
    '/auth/register',
    { name: 'Evil', email: newEmail('evil'), password: 'SecurePass123' },
    { headers: { origin: 'https://evil.example' } },
  );
  assert.equal(badOrigin.status, 403);
  assert.equal(badOrigin.data.code, 'ORIGIN_NOT_ALLOWED');
  const allowedOriginClient = new ApiClient(base);
  const allowedOrigin = await allowedOriginClient.post(
    '/auth/register',
    { name: 'Allowed Origin', email: newEmail('allowed'), password: 'SecurePass123' },
    { headers: { origin: 'https://customer-support-crm-frontend.vercel.app' } },
  );
  assert.equal(allowedOrigin.status, 201);
  userIds.push(allowedOrigin.data.user.id);

  // Logout requires the CSRF token and destroys the server-side session.
  const logoutClient = await loginClient(base, active.email, active.password);
  const oldCookie = logoutClient.cookieHeader();
  assert.equal((await logoutClient.post('/auth/logout', {}, { csrf: false })).status, 403);
  const loggedOut = await logoutClient.post('/auth/logout', {});
  assert.equal(loggedOut.status, 200);
  assert.equal(logoutClient.cookieHeader(), '');
  const reuse = await fetch(`${base}/api/auth/me`, { headers: { cookie: oldCookie } });
  assert.equal(reuse.status, 401);

  // Expired sessions are rejected and removed.
  const expiring = await loginClient(base, active.email, active.password);
  const sessions = await db.session.findMany({ where: { userId: active.user.id }, orderBy: { createdAt: 'desc' } });
  assert.ok(sessions.length > 0);
  await db.session.update({ where: { id: sessions[0].id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await expiring.get('/auth/me');
  assert.equal(expired.status, 401);
  assert.equal(await db.session.findUnique({ where: { id: sessions[0].id } }), null);

  // Remember-me creates a long-lived persistent session; default is shorter.
  const remembered = await new ApiClient(base).post('/auth/login', { email: active.email, password: active.password, rememberMe: true });
  assert.equal(remembered.status, 200);
  const rememberCookie = remembered.headers.getSetCookie().find(cookie => cookie.startsWith('relay_session='));
  assert.ok(rememberCookie && /Max-Age=2592000/i.test(rememberCookie));
  const latest = await db.session.findFirstOrThrow({ where: { userId: active.user.id }, orderBy: { createdAt: 'desc' } });
  assert.ok(latest.expiresAt.getTime() > Date.now() + 25 * 24 * 60 * 60 * 1000);
  const defaultLogin = await new ApiClient(base).post('/auth/login', { email: active.email, password: active.password });
  const defaultCookie = defaultLogin.headers.getSetCookie().find(cookie => cookie.startsWith('relay_session='));
  assert.ok(defaultCookie && /Max-Age=43200/i.test(defaultCookie));
});

test('change-password verifies the current password and rotates every session', async () => {
  const active = await createTrackedUser({ role: 'USER', status: 'ACTIVE', password: 'OldPassword123' });
  const clientOne = await loginClient(base, active.email, active.password);
  const clientTwo = await loginClient(base, active.email, active.password);

  const wrongCurrent = await clientOne.post('/auth/change-password', { currentPassword: 'WrongPass123', newPassword: 'NewPassword123' });
  assert.equal(wrongCurrent.status, 400);
  assert.equal(wrongCurrent.data.code, 'INVALID_PASSWORD');
  const samePassword = await clientOne.post('/auth/change-password', { currentPassword: 'OldPassword123', newPassword: 'OldPassword123' });
  assert.equal(samePassword.status, 400);
  assert.equal(samePassword.data.code, 'PASSWORD_REUSE');
  assert.equal((await clientOne.post('/auth/change-password', { currentPassword: 'OldPassword123', newPassword: 'weak' })).status, 400);
  assert.equal((await clientOne.post('/auth/change-password', { currentPassword: 'OldPassword123', newPassword: 'NewPassword123' }, { csrf: false })).status, 403);

  const changed = await clientOne.post('/auth/change-password', { currentPassword: 'OldPassword123', newPassword: 'NewPassword123' });
  assert.equal(changed.status, 200);
  assert.equal(changed.data.user.id, active.user.id);
  assert.equal(typeof changed.data.csrfToken, 'string');
  assert.equal((await clientOne.get('/auth/me')).status, 200);
  assert.equal((await clientTwo.get('/auth/me')).status, 401);
  assert.equal((await new ApiClient(base).post('/auth/login', { email: active.email, password: 'OldPassword123' })).status, 401);
  assert.equal((await new ApiClient(base).post('/auth/login', { email: active.email, password: 'NewPassword123' })).status, 200);

  const stored = await db.user.findUniqueOrThrow({ where: { id: active.user.id } });
  assert.equal(await verifyPassword('NewPassword123', stored.passwordHash), true);
  assert.equal(await verifyPassword('OldPassword123', stored.passwordHash), false);
});

test('login is rate limited after repeated failed attempts', async () => {
  const client = new ApiClient(base);
  const email = newEmail('ratelimit');
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await client.post('/auth/login', { email, password: 'WrongPass123' });
    assert.equal(response.status, 401);
  }
  const limited = await client.post('/auth/login', { email, password: 'WrongPass123' });
  assert.equal(limited.status, 429);
  assert.equal(limited.data.code, 'RATE_LIMITED');
});

test('admin invitations provision agent accounts with one-time tokens and safe agent linking', async () => {
  const agentOne = randomUUID();
  const agentTwo = randomUUID();
  agentIds.push(agentOne, agentTwo);
  await db.agent.create({ data: { id: agentOne, name: 'Agent One', email: `agent-${randomUUID()}@example.com` } });
  await db.agent.create({ data: { id: agentTwo, name: 'Agent Two', email: `agent-${randomUUID()}@example.com` } });

  const inviteEmail = newEmail('invited');
  const invited = await adminClient.post('/users/invite', { name: 'Invited Agent', email: inviteEmail, agentId: agentOne });
  assert.equal(invited.status, 201);
  const invitedId = invited.data.user.id as string;
  userIds.push(invitedId);
  assert.equal(invited.data.user.role, 'USER');
  assert.equal(invited.data.user.status, 'PENDING');
  assert.equal(invited.data.user.agentId, agentOne);
  assert.equal(invited.data.user.invitePending, true);
  assert.equal(typeof invited.data.inviteToken, 'string');
  assert.ok(invited.data.inviteToken.length >= 32);
  assert.equal(invited.data.invitePath, `/?invite=${encodeURIComponent(invited.data.inviteToken)}`);
  assert.ok(!JSON.stringify(invited.data).includes('passwordHash'));
  assert.ok(!JSON.stringify(invited.data).includes('inviteTokenHash'));

  const storedInvite = await db.user.findUniqueOrThrow({ where: { id: invitedId } });
  assert.notEqual(storedInvite.inviteTokenHash, invited.data.inviteToken);
  assert.match(storedInvite.inviteTokenHash ?? '', /^[0-9a-f]{64}$/);
  assert.equal(await verifyPassword('anything', storedInvite.passwordHash), false);
  assert.equal((await adminClient.post('/users/invite', { name: 'Duplicate', email: inviteEmail })).status, 409);
  assert.equal((await adminClient.post('/users/invite', { name: 'Other', email: newEmail('other'), agentId: agentOne })).status, 409);
  assert.equal((await adminClient.post('/users/invite', { name: 'Missing', email: newEmail('missing'), agentId: randomUUID() })).status, 404);
  assert.equal((await adminClient.post('/users/invite', { name: 'Bad', email: 'nope' })).status, 400);

  assert.equal((await new ApiClient(base).post('/auth/accept-invite', { token: 'x'.repeat(40), password: 'InvitePass123' })).status, 400);
  assert.equal((await new ApiClient(base).post('/auth/accept-invite', { token: invited.data.inviteToken, password: 'short' })).status, 400);
  const accepted = await new ApiClient(base).post('/auth/accept-invite', { token: invited.data.inviteToken, password: 'InvitePass123' });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.email, inviteEmail);
  assert.equal((await new ApiClient(base).post('/auth/accept-invite', { token: invited.data.inviteToken, password: 'AnotherPass123' })).status, 400);

  const inviteClient = await loginClient(base, inviteEmail, 'InvitePass123');
  const profile = await inviteClient.get('/auth/me');
  assert.equal(profile.status, 200);
  assert.equal(profile.data.user.status, 'ACTIVE');
  assert.equal(profile.data.user.agent.id, agentOne);
  assert.equal(profile.data.user.agent.name, 'Agent One');
  const storedAfter = await db.user.findUniqueOrThrow({ where: { id: invitedId } });
  assert.equal(storedAfter.inviteTokenHash, null);
  assert.equal(storedAfter.inviteExpiresAt, null);
  assert.equal(await verifyPassword('InvitePass123', storedAfter.passwordHash), true);

  const second = await createTrackedUser({ role: 'USER', status: 'ACTIVE' });
  assert.equal((await adminClient.patch(`/users/${second.user.id}/agent`, { agentId: agentOne })).status, 409);
  const linked = await adminClient.patch(`/users/${second.user.id}/agent`, { agentId: agentTwo });
  assert.equal(linked.status, 200);
  assert.equal(linked.data.agentId, agentTwo);
  assert.equal(linked.data.agent.id, agentTwo);
  assert.equal((await adminClient.patch(`/users/${second.user.id}/agent`, { agentId: null })).data.agentId, null);
  assert.equal((await adminClient.patch(`/users/${admin.user.id}/agent`, { agentId: agentTwo })).status, 400);
  assert.equal((await adminClient.patch(`/users/${randomUUID()}/agent`, { agentId: agentTwo })).status, 404);
  assert.equal((await adminClient.patch(`/users/${second.user.id}/agent`, { agentId: randomUUID() })).status, 404);
  assert.equal((await inviteClient.patch(`/users/${second.user.id}/agent`, { agentId: agentOne })).status, 403);
  assert.equal((await adminClient.patch(`/users/${second.user.id}/agent`, { agentId: 'not-a-uuid' })).status, 400);
});

test('admin user management supports search, detail, role changes and self-lockout safeguards', async () => {
  const list = await adminClient.get(`/users?search=${encodeURIComponent(admin.email)}&limit=100`);
  assert.equal(list.status, 200);
  assert.ok(list.data.items.some((user: any) => user.id === admin.user.id));
  assert.ok(list.data.items.every((user: any) => user.passwordHash === undefined && user.inviteTokenHash === undefined));
  assert.equal((await adminClient.get(`/users?status=ACTIVE&role=ADMIN&limit=100`)).status, 200);
  assert.equal((await adminClient.get('/users?role=SUPERADMIN')).status, 400);
  assert.equal((await adminClient.get('/users?page=0')).status, 400);

  const detail = await adminClient.get(`/users/${admin.user.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.email, admin.email);
  assert.equal(detail.data.passwordHash, undefined);
  assert.equal((await adminClient.get(`/users/${randomUUID()}`)).status, 404);
  assert.equal((await adminClient.get('/users/not-a-uuid')).status, 400);

  assert.equal((await adminClient.patch(`/users/${admin.user.id}/status`, { status: 'DISABLED' })).status, 400);
  assert.equal((await adminClient.patch(`/users/${admin.user.id}/status`, { status: 'REJECTED' })).status, 400);
  assert.equal((await adminClient.patch(`/users/${admin.user.id}/role`, { role: 'USER' })).status, 400);

  const secondAdmin = await createTrackedUser({ role: 'ADMIN', status: 'ACTIVE' });
  const secondAdminClient = await loginClient(base, secondAdmin.email, secondAdmin.password);
  assert.equal((await secondAdminClient.get('/users')).status, 200);
  const demoted = await adminClient.patch(`/users/${secondAdmin.user.id}/role`, { role: 'USER' });
  assert.equal(demoted.status, 200);
  assert.equal(demoted.data.role, 'USER');
  assert.equal((await secondAdminClient.get('/users')).status, 403);

  const candidate = await createTrackedUser({ role: 'USER', status: 'ACTIVE' });
  const promoted = await adminClient.patch(`/users/${candidate.user.id}/role`, { role: 'ADMIN' });
  assert.equal(promoted.status, 200);
  assert.equal(promoted.data.role, 'ADMIN');
  assert.equal((await adminClient.patch(`/users/${candidate.user.id}/role`, { role: 'USER' })).status, 200);

  const pending = await registerPending();
  assert.equal((await adminClient.patch(`/users/${pending.userId}/role`, { role: 'ADMIN' })).status, 400);
});

test('administrator bootstrap cannot create a second administrator and validates configuration', async () => {
  const previous = {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    name: process.env.ADMIN_NAME,
  };
  try {
    const blockedEmail = newEmail('bootstrap');
    process.env.ADMIN_EMAIL = blockedEmail;
    process.env.ADMIN_PASSWORD = 'BootstrapPass123';
    process.env.ADMIN_NAME = 'Bootstrap Admin';
    const result = await ensureBootstrapAdmin();
    assert.deepEqual(result, { created: false, reason: 'admin_exists' });
    assert.equal(await db.user.count({ where: { email: blockedEmail } }), 0);

    process.env.ADMIN_EMAIL = newEmail('bootstrap-weak');
    process.env.ADMIN_PASSWORD = 'short';
    await assert.rejects(ensureBootstrapAdmin(), /Invalid administrator bootstrap environment/);
    assert.equal(await db.user.count({ where: { email: process.env.ADMIN_EMAIL } }), 0);
  } finally {
    if (previous.email === undefined) delete process.env.ADMIN_EMAIL; else process.env.ADMIN_EMAIL = previous.email;
    if (previous.password === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = previous.password;
    if (previous.name === undefined) delete process.env.ADMIN_NAME; else process.env.ADMIN_NAME = previous.name;
  }
});

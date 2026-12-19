# Relay — Customer Support CRM

A production-ready customer support CRM with a Node.js/Express/TypeScript API, PostgreSQL through Prisma, and a React (Vite) workspace. Authentication supports two roles (`ADMIN`, `USER`) with server-side sessions, CSRF protection, administrator approval of signups, agent-account linking, and an audit-friendly migration path that preserves existing CRM records.

## Requirements

- Node.js 22 or newer and npm
- PostgreSQL 16 or newer, or Docker Compose to run the included local database

## Local installation

1. Install dependencies: `npm ci` and `npm ci --prefix frontend`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `PORT`, and (for the initial administrator) `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
3. Start PostgreSQL with `docker compose up -d`, or use an existing PostgreSQL database. Wait for the database to become healthy before migrating.
4. Run `npm run db:generate` to generate the Prisma client.
5. Run `npm run db:migrate` to apply the committed migrations (safe and additive — existing `Customer`, `Agent`, and `Ticket` data is untouched).
6. Provision the first administrator with `npm run bootstrap:admin`, or simply start the server once with the `ADMIN_*` variables set. The bootstrap creates exactly one `ADMIN` and becomes a no-op as soon as any administrator exists. Remove `ADMIN_PASSWORD` after the first boot.
7. Optionally run `npm run db:seed` for local demo data. **Never run the seed in production.**
8. Run `npm run dev` for the API at `http://localhost:3000/api`. Run `npm run dev:ui` in another terminal and open `http://127.0.0.1:5173/`.

For a compiled server run `npm run build` then `npm start`. Set `DATABASE_URL` in the environment or `.env` for both development and production. The server connects to the database before listening.

## Authentication and RBAC

### Roles and account states

- **ADMIN** — full access to CRM data plus User Management (approve/reject accounts, activate/deactivate, change roles, link existing agents, invite agents).
- **USER** — support agent access: view customers, view/create tickets and update ticket status, view their own profile. Cannot manage customers, assign tickets, view the agent directory, or manage users.
- **Account statuses** — `PENDING` (new public signups, blocked from CRM data until approved), `ACTIVE`, `REJECTED`, `DISABLED`. Rejected/disabled accounts are signed out immediately and cannot sign in.

Public signup always creates a `USER` in `PENDING` status; extra fields such as `role` or `agentId` are stripped and never trusted. Only an `ADMIN` can approve or reject accounts. Administrators cannot demote themselves, deactivate/reject themselves, remove the last active administrator, or link an administrator account to an agent. Agent linking is one-to-one through a nullable unique `User.agentId`; existing agents are never duplicated automatically.

### Sessions, cookies, CSRF and passwords

- Passwords are hashed with `bcryptjs` (cost 12); unknown-email logins compare against a dummy hash and all credential failures return the same generic `Invalid email or password` error.
- Sessions are server-side `Session` rows. Only SHA-256 hashes of the session token and CSRF token are stored. Tokens are random 32-byte base64url values.
- Cookies are `HttpOnly` (`relay_session`), `SameSite=Lax`, `Secure` in production/HTTPS (override with `COOKIE_SECURE`), and the readable companion `relay_csrf` cookie is used only as a double-submit hint. Default session lifetime is 12 hours; “Remember me” extends it to 30 days. Changing a password revokes every session and issues a fresh one.
- State-changing requests require the `X-CSRF-Token` header matching the server-side session hash and pass an origin allow-list guard. No auth tokens are stored in `localStorage`/`sessionStorage`.
- Login, registration, invite acceptance, and password-change endpoints are rate-limited (`express-rate-limit`) by IP/account with configurable limits.
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store`) and a credential-aware CORS allow-list are applied globally.

### Bootstrap, invitations and account linking

- **Initial admin:** set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (must meet the password policy: 8–72 chars, letter + number), and optionally `ADMIN_NAME`; `ensureBootstrapAdmin()` runs on server start and via `npm run bootstrap:admin`. It takes a PostgreSQL advisory lock, creates at most one initial administrator, and never runs if any `ADMIN` already exists.
- **Signup → approval:** the user receives a pending session so the UI can show the “Account pending approval” screen and check status; CRM endpoints respond `403 ACCOUNT_PENDING` until an administrator approves them.
- **Admin invite:** `POST /api/users/invite` creates a `PENDING` `USER` (optionally linked to an unlinked existing agent) with a random password hash and a one-time invitation token stored only as a SHA-256 hash (72-hour expiry). The raw token is returned once along with `invitePath: "/?invite=<token>"`. `POST /api/auth/accept-invite` sets the invitee's password, activates the account, and clears the token. The workspace User Management page provides a dialog to generate/copy this link.

## Permission matrix

| Capability | ADMIN | USER (active) | PENDING / REJECTED / DISABLED |
| --- | --- | --- | --- |
| Sign up / log in | n/a | n/a | Pending can log in to pending screen; rejected/disabled denied |
| Read own profile (`GET /api/auth/me`) | Yes | Yes | Pending yes; rejected/disabled 401 |
| Change own password | Yes | Yes | Pending no (active only) |
| Dashboard read | Yes (+ totals for agents/users/pending) | Yes (CRM ticket/customer totals only) | No |
| Customer list/get | Yes | Yes | No |
| Customer create/update/delete | Yes | No (`403`) | No |
| Ticket list/get/create | Yes (may assign on create) | Yes (cannot set `agentId` on create) | No |
| Ticket status update | Yes | Yes | No |
| Ticket assignment | Yes | No (`403`) | No |
| Agent directory + linked account summary | Yes | No (`403`) | No |
| Own linked agent summary | Yes (in me) | Yes (in me) | Pending (in me only) |
| User management (list/detail/search, invite) | Yes | No (`403`) | No |
| Approve/reject/activate/deactivate users | Yes (with self/last-admin guards) | No | No |
| Change roles | Yes (not self; cannot remove last active admin) | No | No |
| Link user ↔ existing agent | Yes (USER accounts only; unique) | No | No |

Permissions are defined centrally in `src/auth/permissions.ts` and enforced on every protected API route through `requireAuth → requireActive → enforceCsrf → requirePermission`. The frontend mirrors permissions only for navigation/route guards.

## React workspace

The `frontend/` directory is the Relay support dashboard using React 19, React Router (`HashRouter`), and Vite.

Routes/pages:

- `/login` — split-screen branding (“Support, made simple.” / “One workspace for better customer relationships.”), email/password login, show/hide password, remember me, validation, loading/error states, link to signup (no fake forgot-password link).
- `/signup` — full name, email, password + confirmation, show/hide toggles, validation, link back to login. Successful signup shows the pending approval screen.
- `/pending` — pending status details, “Check approval status” refresh, sign out.
- `/?invite=<token>` (also `#/accept-invite?token=...`) — invitee sets a password and activates their account.
- `/unauthorized` — shown when a signed-in user opens an admin-only route.
- Protected workspace: `/dashboard`, `/customers`, `/tickets`, `/profile`, plus admin-only `/agents` and `/users`. The shell shows the signed-in name, role, account status, role-aware navigation, refresh, and sign out.

Admin User Management (`/users`) supports searching/filtering users, viewing details, approving/rejecting pending accounts, activating/deactivating accounts, changing roles, linking/unlinking existing agents, and inviting agents. `window.confirm` is used for destructive customer deletion.

`frontend/src/api.ts` wraps `fetch` with `credentials: 'include'`, attaches `X-CSRF-Token` from memory (restored from the readable cookie after refresh), never uses storage tokens, and raises typed `ApiError`s. `AuthContext` restores the session via `GET /api/auth/me` and listens for global `401` events to clear signed-in state.

For local development, keep the backend running with `npm run dev` and run `npm run dev:ui`; Vite proxies `/api` to `http://localhost:3000`. Build with `npm run build:ui` and preview with `npm run preview --prefix frontend` (`http://127.0.0.1:4173/`).

## Environment variables

### Backend (`.env` / Railway service variables)

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. |
| `PORT` | No (default `3000`) | API listen port. Railway supplies this. |
| `NODE_ENV` | Recommended | `production` enables secure cookies and production origin defaults. |
| `ADMIN_NAME` | Bootstrap only | Display name for the initial administrator (default “Administrator”). |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Bootstrap only | One-time initial administrator credentials. Remove `ADMIN_PASSWORD` after first successful boot. |
| `FRONTEND_ORIGINS` | Optional | Comma-separated extra allowed browser origins (for custom frontend domains). |
| `COOKIE_SECURE` | Optional | Force cookie `Secure` flag (`true`/`false`); defaults from `NODE_ENV`/request protocol. |
| `LOGIN_RATE_LIMIT_MAX` | No (default `10`) | Failed logins per IP+email per 15 minutes. |
| `REGISTER_RATE_LIMIT_MAX` | No (default `10`) | Registrations per IP+email per hour. |
| `INVITE_RATE_LIMIT_MAX` | No (default `10`) | Invite acceptances per IP per 15 minutes. |
| `CHANGE_PASSWORD_RATE_LIMIT_MAX` | No (default `10`) | Password changes per user per 15 minutes. |

### Frontend (Vercel project / `frontend/.env.local`)

| Variable | Purpose |
| --- | --- |
| `BACKEND_URL` | Railway API origin (e.g. `https://your-service.up.railway.app`) used by the serverless proxy `frontend/api/[...path].js`. Required on Vercel. |
| `VITE_API_BASE_URL` | API base path baked into the build; defaults to `/api` (same-origin proxy). |

Keep `.env` files and connection strings out of source control. No secrets are exposed to the frontend bundle.

## API reference

All request bodies use JSON with `Content-Type: application/json`; validation errors return `400` with `details`. IDs are UUIDs and timestamps are ISO 8601 strings. Error bodies contain `error` and, where applicable, a machine-readable `code` (`UNAUTHENTICATED`, `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `ACCOUNT_DISABLED`, `FORBIDDEN`, `CSRF_INVALID`, `ORIGIN_NOT_ALLOWED`, `INVALID_CREDENTIALS`, `EMAIL_IN_USE`, `INVALID_PASSWORD`, `PASSWORD_REUSE`, `INVITE_INVALID`, `RATE_LIMITED`, `SELF_LOCKOUT`, `SELF_ROLE_CHANGE`, `LAST_ADMIN`, `INVALID_STATUS_TRANSITION`, `ROLE_NOT_AGENT`, `AGENT_ALREADY_LINKED`, `CUSTOMER_HAS_TICKETS`).

### Public / auth endpoints

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/api/health` | DB health (`200`/`503`). |
| GET | `/api` | API index. |
| POST | `/api/auth/register` | Public signup (`name`, `email`, `password`) → always `USER` + `PENDING`; creates pending session and returns `201 { user, csrfToken, message }`. |
| POST | `/api/auth/login` | `email`, `password`, optional `rememberMe` → session cookies + `{ user, csrfToken }`. Pending users may sign in for the pending screen; rejected/disabled receive generic `401`. |
| POST | `/api/auth/logout` | Revokes the server-side session and clears cookies (CSRF required). |
| GET | `/api/auth/me` | Current safe user (including linked agent) + session timestamps. |
| POST | `/api/auth/change-password` | `currentPassword`, `newPassword`; revokes all sessions and rotates cookies. |
| POST | `/api/auth/accept-invite` | `token`, `password`; activates invited account and clears one-time token. |

### CRM endpoints (authenticated + active)

| Method | Endpoint | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/customers` | ADMIN | Create with `name`, `email`, optional nullable `phone`. |
| GET | `/api/customers`, `/api/customers/:id` | ADMIN, USER | List (newest first) / get customer. |
| PATCH | `/api/customers/:id` | ADMIN | Update one or more of `name`, `email`, `phone` (null clears). |
| DELETE | `/api/customers/:id` | ADMIN | Delete customer without tickets; `409 CUSTOMER_HAS_TICKETS` otherwise. |
| POST | `/api/tickets` | ADMIN, USER | Create `customerId`, `subject`, `description`, optional `agentId` (ADMIN only; USER-supplied `agentId` → `403`). New tickets are `OPEN`. |
| GET | `/api/tickets`, `/api/tickets/:id` | ADMIN, USER | Paginated list (`page` ≥ 1, `limit` 1–100, optional `status`) / details with customer and agent. |
| PATCH | `/api/tickets/:id/status` | ADMIN, USER | Set `OPEN`, `IN_PROGRESS`, or `RESOLVED`. |
| PATCH | `/api/tickets/:id/assignment` | ADMIN | Set `agentId` to an existing agent UUID or `null` to unassign. |
| GET | `/api/agents` | ADMIN | List agents with linked account summary (`user` or `null`; never password/invite hashes). |
| GET | `/api/dashboard` | ADMIN, USER | Ticket/customer totals; ADMIN additionally receives `totalAgents`, `totalUsers`, `pendingAccounts`. |

### User management endpoints (ADMIN only)

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/api/users` | Paginated users; optional `search` (name/email contains), `role`, `status`, `page`, `limit`. Returns `invitePending` and `inviteExpiresAt`, never password/invite hashes. |
| POST | `/api/users/invite` | Create invited pending `USER` (`name`, `email`, optional `agentId`); response includes raw `inviteToken` and `invitePath` exactly once. |
| GET | `/api/users/:id` | User detail (safe fields + linked agent summary). |
| PATCH | `/api/users/:id/status` | `{ status: "ACTIVE" \| "REJECTED" \| "DISABLED" }`. Reject only pending; disable only active; self-deactivation/rejection and removing the last active admin are rejected. Non-active sessions are revoked immediately. |
| PATCH | `/api/users/:id/role` | `{ role: "ADMIN" \| "USER" }`. Active accounts only; cannot change own role; cannot demote the last active admin. |
| PATCH | `/api/users/:id/agent` | `{ agentId: uuid \| null }`. `USER` accounts only; target agent must exist and must not be linked elsewhere (`409 AGENT_ALREADY_LINKED`). |

## Database migration and data preservation

The authentication migration is `prisma/migrations/20261219174908_add_auth_users_sessions/migration.sql`. It is strictly additive:

- Only `CREATE TYPE "UserRole"`, `CREATE TYPE "UserStatus"`, `CREATE TABLE "User"`, `CREATE TABLE "Session"`, indexes, and foreign keys.
- It does not alter, drop, truncate, delete, or update existing `"Customer"`, `"Agent"`, or `"Ticket"` tables. `"Agent"` is only referenced by a new nullable unique foreign key from `"User"."agentId"` (`ON DELETE SET NULL`).
- No existing records are rewritten; no agents are duplicated; no administrator is auto-created from existing agent rows.

Run `npm run verify:data` (read-only) to print counts and referential-integrity checks (`ticketsMissingCustomer`, `ticketsWithInvalidAgent`, `duplicateAgentLinks`). On the local development database before/after applying the migration, counts remained unchanged (17 customers / 7 agents / 21 tickets at development time; production expected 16 / 5 / 16 and must be verified after deployment with this script against production read-only credentials or by SQL counts). Always take a backup before deploying schema changes; `prisma migrate deploy` runs only additive SQL and never seeds or resets data.

## Production deployment

No deployment has been performed automatically as part of this work. Apply changes deliberately:

1. **Back up** the production PostgreSQL database (Railway backup or `pg_dump`).
2. **Railway backend:** deploy the repository root. The existing `Dockerfile`/`start:production` runs `npm run db:migrate` (`prisma migrate deploy`) before starting the compiled API, and never runs the seed. Set service variables:
   - `DATABASE_URL` = Railway PostgreSQL reference
   - `NODE_ENV=production`
   - `PORT` (Railway supplies it)
   - `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` for the first boot only (or run `npm run bootstrap:admin:prod` once inside the service with those variables set)
   - optional `FRONTEND_ORIGINS`, `COOKIE_SECURE` (defaults to secure in production), rate-limit overrides
3. Deploy and inspect logs: migration applied, `Initial administrator account provisioned from environment.` (or skipped if an admin exists), and `GET /api/health` returns `200 { status: "ok", database: "connected" }`.
4. Verify data preservation with read-only SQL counts / `npm run verify:data` (expect production 16 customers, 5 agents, 16 tickets) and confirm no duplicate agents were created.
5. **Remove `ADMIN_PASSWORD`** (and ideally `ADMIN_EMAIL`/`ADMIN_NAME`) from the running service environment after confirming the administrator can sign in. If an admin already exists, bootstrap is a no-op regardless.
6. **Vercel frontend:** project root `frontend`, install `npm ci --prefix frontend`, build `npm run build`, output `dist`. Set:
   - `BACKEND_URL=https://crm-api-production-68078ce6.up.railway.app` (the Railway API **origin**; used by `frontend/api/[...path].js`)
   - `VITE_API_BASE_URL=/api` (default if unset)
   Deploy. All `/api/*` requests are handled by the same-origin serverless proxy, which forwards cookies, `X-CSRF-Token`, `Origin`, `X-Forwarded-For`/`X-Forwarded-Host`, and `Set-Cookie` so sessions, CSRF, and origin checks work across the Railway/Vercel split. If the Railway URL changes, update `BACKEND_URL` (there are no hardcoded nested rewrites in `frontend/vercel.json`).
7. Smoke test: `GET /api/health`, sign in as the initial admin, confirm role-gated navigation and User Management, approve/sign in a test user (delete or disable afterward if not wanted), confirm browser cookies are `HttpOnly; Secure; SameSite=Lax` in production.

Local development continues to use Vite's `/api` proxy to `http://localhost:3000`. Deployments do not transfer local CRM records to Railway.

## Tests, builds, linting and audit

Backend integration tests run against a live PostgreSQL database (`DATABASE_URL`) using ephemeral HTTP servers and create uniquely named records that are cleaned up; snapshot assertions verify existing CRM rows and relationships are unchanged. Never point tests at production.

```bash
npm run build                      # backend TypeScript compile
npm test                           # backend API/auth/RBAC/data-preservation tests
npm run lint                       # oxlint backend
npm run verify:data                # read-only DB counts/integrity check

npm run build --prefix frontend    # frontend type-check + Vite build
npm test --prefix frontend         # Vitest + Testing Library UI tests
npm run lint --prefix frontend     # oxlint frontend

npm audit                          # backend dependency audit
npm audit --prefix frontend        # frontend dependency audit
```

What is covered:

- **Backend `tests/auth.test.ts`**: registration defaults/stripping privilege fields, bcrypt hash storage and no hash leakage, duplicate email, weak input, cookie flags, session restoration, pending blocking, generic login errors, approval/rejection/activation/disable with session invalidation, CSRF/origin checks, logout, session expiry cleanup, remember-me lifetimes, change-password rotation, login rate limiting, invite flow and one-time token hashing, agent linking uniqueness, admin search/detail/role changes, self-lockout/last-admin safeguards, bootstrap one-time behavior.
- **Backend `tests/api.test.ts`**: unauthenticated rejection, role-based customer/ticket/agent/dashboard permissions, ticket assignment restrictions, customer deletion guard, pagination/filter validation, error handling, existing CRM behavior.
- **Backend `tests/preservation.test.ts`**: migration SQL is additive and never drops/truncates/alters existing tables; auth/linking/user-management operations leave existing customer/agent/ticket/user records and relationships unchanged.
- **Frontend `src/auth/validation.test.ts`**, **`auth-flow.test.tsx`**, **`admin-access.test.tsx`**: field validation, split-screen auth UI, show/hide password, validation errors, login/remember-me/CSRF header, role-aware nav and sign out, signup pending screen, invite token acceptance, protected/admin route guards, unauthorized screen, login redirect to originally requested page, admin pending-account approval with CSRF header, safe response handling, debounced search refetch.

## Dependency audit notes

`npm audit` initially reported four high-severity advisories in the Prisma development tool chain (`prisma` → `@prisma/config` → `deepmerge-ts` and `effect`). These packages are dev/build-time only, not runtime dependencies. The root `package.json` pins patched versions via npm `overrides` (`"deepmerge-ts": "8.0.2"`, `"effect": "3.22.6"`). Prisma schema validation/generation still works, and both `npm audit` (backend, including dev) and `npm audit --prefix frontend` report **0 vulnerabilities**. Runtime auth dependency `bcryptjs` was added, plus `express-rate-limit`; frontend added `react-router-dom` and dev test/lint tooling (`vitest`, `jsdom`, Testing Library, `oxlint`).

## Known limitations / operational notes

- Rate limiting uses express-rate-limit's in-memory store, so limits are per backend instance; with multiple Railway replicas use a shared store (e.g. Redis) for globally consistent limits. `trust proxy` is set to `1` for Railway/Vercel; ensure your deployment topology matches one proxy hop or update accordingly.
- No email delivery exists. Public signups are approved manually in User Management; administrator-initiated invites return a one-time link that the admin copies and shares out-of-band. There is no self-service forgot-password flow (intentionally no fake link); password changes require the current password.
- Sessions are database-backed; expired sessions are lazily deleted when presented and non-active accounts have sessions revoked on status change. Old expired rows may accumulate unless periodically cleaned (`DELETE FROM "Session" WHERE "expiresAt" < now()`).
- `bcryptjs` is pure JavaScript for portable installs; cost 12 is secure but native Argon2id/bcrypt bindings would be faster at very high login volume.
- CSRF uses a readable `relay_csrf` companion cookie plus in-memory token and server-side hashed session check; it is not a substitute for XSS prevention, so keep CSP/proxy configuration hardened.
- The frontend uses `HashRouter` deliberately to avoid server rewrite requirements; invite links use `/?invite=<token>` and work with static/Vercel hosting.
- Production data was not touched during this work; local integration tests use the local database and restore/clean tracked records. The local database may contain extra development/test rows compared with production; verify counts with `npm run verify:data` before/after deployment.

## Project layout

- `src/app.ts` — Express app, security headers, CORS allow-list, origin guard, auth attachment.
- `src/routes.ts` — public/auth + protected CRM routes with permission middleware.
- `src/controllers.ts`, `src/services/` — CRM handlers and Prisma operations.
- `src/errors.ts` — central error mapping with machine-readable codes.
- `src/schemas.ts` — Zod validation for CRM and auth/user inputs.
- `src/auth/` — config, tokens/cookies, password hashing, permissions, middleware, rate limiting, auth/session/invite service, admin user service, controllers/routes, bootstrap, serializers.
- `src/scripts/` — `bootstrap-admin.ts`, read-only `verify-data.ts`.
- `prisma/` — schema, additive migrations, seed (local/demo only).
- `frontend/src/auth/` — AuthContext, guards, validation, auth pages.
- `frontend/src/workspace/` — workspace shell, overview, customers, tickets, agents, user management, profile.
- `frontend/src/components/`, `frontend/src/api.ts`, `frontend/api/[...path].js`, `frontend/vercel.json`.
- `tests/` — backend integration/auth/RBAC/preservation tests.

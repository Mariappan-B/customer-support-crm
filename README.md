# Customer Support CRM API

A Node.js and Express API for managing customers, support tickets and agent assignments. PostgreSQL stores the data through Prisma. Requests are validated with Zod.

## Requirements

- Node.js 22 or newer and npm
- PostgreSQL 16 or newer, or Docker Compose to run the included local database

## Installation

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and `PORT` as needed. The example credentials are for local development.
3. Start PostgreSQL with `docker compose up -d`, or use an existing PostgreSQL database. Wait for the database to become healthy before migrating.
4. Run `npm run db:generate` to generate the Prisma client.
5. Run `npm run db:migrate` to apply the committed migrations.
6. Run `npm run db:seed` to add example customers, agents and tickets. The seed can be run again without duplicating its records.
7. Run `npm run dev` for the development server. The API is available at `http://localhost:3000/api` by default.

The seed creates Tamil demo customers, agents and linked tickets using stable IDs. Repeat runs leave existing records unchanged. Older seed records are retained because they may have been edited or linked to user tickets. An email collision with another record cancels the seed without committing changes.

For a compiled server, run `npm run build` followed by `npm start`. Set `DATABASE_URL` in the environment or `.env` for both development and production. The server connects to the database before listening.

## React workspace

The `frontend/` directory contains the Relay support dashboard. It provides an overview, a searchable customer directory, ticket creation and editing, status filtering, assignment and an agent directory.

Install frontend dependencies with `npm ci --prefix frontend`. Keep the backend running with `npm run dev` in one terminal, then run `npm run dev:ui` in another. Open `http://127.0.0.1:5173/`. The Vite development server forwards `/api` requests to `http://localhost:3000`.

Run `npm run build:ui` to type-check and build the frontend into `frontend/dist`. To preview the build locally, run `npm run preview --prefix frontend` while the backend is running and open `http://127.0.0.1:4173/`.

## Production deployment

Railway builds the backend from the root `Dockerfile`. Its production start command runs `prisma migrate deploy` before starting the API. The server reads `PORT` and `DATABASE_URL` from the environment. Set `DATABASE_URL` to the Railway PostgreSQL service reference. The deployment never runs the seed script.

The health endpoint is `GET /api/health`. It returns 200 when PostgreSQL responds and 503 when the connection is unavailable.

For Vercel, select `frontend` as the project root. The build command is `npm run build` and the output directory is `dist`. Set `BACKEND_URL` to the Railway API service origin, such as `https://your-service.up.railway.app`, and `VITE_API_BASE_URL` to `/api`. The Vercel function forwards top-level API requests. Nested API routes use the Railway origin in `frontend/vercel.json`, which must be updated if the backend URL changes. Local development continues to use Vite's `/api` proxy.

Keep environment files and database connection strings out of source control. Deployments do not transfer local CRM records to Railway.

## API reference

All request bodies use JSON with `Content-Type: application/json`. IDs are UUIDs. Timestamps are returned as ISO 8601 strings.

| Method | Endpoint | Request or behavior |
| --- | --- | --- |
| GET | `/api` | API index with links to the main endpoints. |
| POST | `/api/customers` | Create with `name`, `email` and optional nullable `phone`. Returns 201. |
| GET | `/api/customers` | List customers, newest first. |
| GET | `/api/customers/:id` | Retrieve a customer. |
| PATCH | `/api/customers/:id` | Update one or more of `name`, `email`, `phone`. Set `phone` to null to clear it. |
| POST | `/api/tickets` | Create with `customerId`, `subject`, `description` and optional `agentId`. Returns 201 with status `OPEN`. |
| GET | `/api/tickets` | List tickets with optional `page`, `limit` and `status` query parameters. |
| GET | `/api/tickets/:id` | Retrieve ticket details, including customer and agent. |
| PATCH | `/api/tickets/:id/status` | Set `status` to `OPEN`, `IN_PROGRESS` or `RESOLVED`. |
| PATCH | `/api/tickets/:id/assignment` | Set `agentId` to an existing agent UUID or null to unassign. |
| GET | `/api/agents` | List available agents and their IDs. |
| GET | `/api/dashboard` | Return `totalCustomers`, `totalTickets`, `openTickets`, `inProgressTickets` and `resolvedTickets`. |

Ticket lists accept `page` starting at 1 and `limit` from 1 to 100. Defaults are 1 and 20. The response contains `items`, `page`, `limit`, `total` and `totalPages`. Use `status=IN_PROGRESS` to filter by status.

Example customer and ticket bodies

```json
{"name":"Arun","email":"arun.demo@gmail.com","phone":"555-0100"}
```

```json
{"customerId":"20000000-0000-4000-8000-000000000001","subject":"Billing question","description":"Please clarify the latest invoice."}
```

Replace `customerId` with the ID returned by customer creation or retrieval. Use `GET /api/agents` to obtain an agent ID. Agent records are provided by the seed and can also be managed through Prisma.

Successful reads and updates return 200. Invalid input returns 400, missing records return 404, and duplicate customer emails return 409. Errors contain an `error` field. Validation errors also include `details`.

## Tests

The integration test uses a live PostgreSQL database and makes HTTP requests to an ephemeral local server. It creates uniquely named records and removes its records after the test. Use a dedicated test database to avoid interference from concurrent changes.

Set `DATABASE_URL` to the test database, apply migrations with `npm run db:migrate`, then run `npm test`. Run `npm run build` to check strict TypeScript compilation. The test covers customer creation, updates, duplicate and missing records, ticket creation, pagination and filtering, assignment, status changes and dashboard totals.

## Project layout

- `src/routes.ts` maps API paths to controllers.
- `src/controllers.ts` validates requests and returns responses.
- `src/services/` implements customer, ticket and dashboard operations.
- `src/schemas.ts` contains request validation schemas.
- `src/errors.ts` handles errors centrally.
- `prisma/` contains the schema, migrations and seed script.
- `tests/` contains the HTTP integration test.

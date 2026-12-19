import 'dotenv/config';
import { z } from 'zod';
import { app } from './app';
import { db } from './db';
import { ensureBootstrapAdmin } from './auth/bootstrap';

const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);

async function start() {
  await db.$connect();
  const bootstrap = await ensureBootstrapAdmin();
  if (bootstrap.created) {
    console.log('Initial administrator account provisioned from environment.');
  } else if (bootstrap.reason === 'not_configured') {
    const administrators = await db.user.count({ where: { role: 'ADMIN' } });
    if (administrators === 0) {
      console.warn('No administrator account exists. Set ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_NAME, then restart or run npm run bootstrap:admin.');
    }
  }
  const server = app.listen(port, () => console.log(`CRM API listening on port ${port}`));
  const stop = () => { server.close(() => { void db.$disconnect(); }); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

void start().catch(async error => {
  console.error('Unable to start API', error instanceof Error ? error.message : error);
  await db.$disconnect();
  process.exitCode = 1;
});

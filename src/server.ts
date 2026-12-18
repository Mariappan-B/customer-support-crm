import 'dotenv/config';
import { z } from 'zod';
import { app } from './app';
import { db } from './db';

const port = z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3000);
async function start() {
  await db.$connect();
  const server = app.listen(port, () => console.log(`CRM API listening on port ${port}`));
  const stop = () => { server.close(() => { void db.$disconnect(); }); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
void start().catch(async error => {
  console.error('Unable to start API', error);
  await db.$disconnect();
  process.exitCode = 1;
});

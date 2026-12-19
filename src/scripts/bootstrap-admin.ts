import 'dotenv/config';
import { ensureBootstrapAdmin } from '../auth/bootstrap';
import { db } from '../db';

async function main(): Promise<void> {
  try {
    const result = await ensureBootstrapAdmin();
    if (result.created) {
      console.log(`Initial administrator provisioned for ${result.email}.`);
    } else if (result.reason === 'admin_exists') {
      console.log('An administrator account already exists; bootstrap skipped.');
    } else {
      console.error('ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_NAME must be set to bootstrap the initial administrator.');
      process.exitCode = 1;
    }
  } finally {
    await db.$disconnect();
  }
}

void main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Administrator bootstrap failed.');
  process.exitCode = 1;
});

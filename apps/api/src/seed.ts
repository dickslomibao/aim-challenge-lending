import 'reflect-metadata';
import 'dotenv/config';
import { seedAccess } from '@whitebank/base';

import dataSource from './data-source';

/** `pnpm db:seed`: idempotent demo data (users, roles, permissions, limits). */
async function main() {
  await dataSource.initialize();
  try {
    await seedAccess(dataSource);
    console.log('Seeded demo users, roles and permissions.');
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import 'reflect-metadata';
import 'dotenv/config';
import { seedAccess, seedProducts } from '@whitebank/base';

import dataSource from './data-source';

/** `pnpm db:seed`: idempotent demo data (users, roles, permissions, limits, products). */
async function main() {
  await dataSource.initialize();
  try {
    await seedAccess(dataSource);
    await seedProducts(dataSource);
    console.log('Seeded demo users, roles, permissions and products.');
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

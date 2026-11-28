import 'reflect-metadata';
import 'dotenv/config';
import { seedAccess, seedDecisioning, seedProducts } from '@whitebank/base';

import dataSource from './data-source';

/** `pnpm db:seed`: idempotent demo data (users, roles, permissions, limits, products, rule set). */
async function main() {
  await dataSource.initialize();
  try {
    await seedAccess(dataSource);
    await seedProducts(dataSource);
    await seedDecisioning(dataSource);
    console.log(
      'Seeded demo users, roles, permissions, products and decisioning.',
    );
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

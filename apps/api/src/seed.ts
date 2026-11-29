import 'reflect-metadata';
import 'dotenv/config';
import {
  seedAccess,
  seedApplicants,
  seedDecisioning,
  seedProducts,
} from '@whitebank/base';

import dataSource from './data-source';

/** `pnpm db:seed`: idempotent demo data (users, roles, permissions, limits, products, rule set, applicants). */
async function main() {
  await dataSource.initialize();
  try {
    await seedAccess(dataSource);
    await seedProducts(dataSource);
    await seedDecisioning(dataSource);
    await seedApplicants(dataSource);
    console.log(
      'Seeded demo users, roles, permissions, products, decisioning and applicants.',
    );
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

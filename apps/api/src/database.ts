import { accessEntities, migrations, productEntities } from '@whitebank/base';
import type { DataSourceOptions } from 'typeorm';

/** One place for DB options: used by the Nest app, the migration CLI and e2e tests. */
export function databaseOptions(
  url = process.env.DATABASE_URL,
): DataSourceOptions {
  if (!url)
    throw new Error('DATABASE_URL is not set (see apps/api/.env.example).');
  return {
    type: 'postgres',
    url,
    entities: [...accessEntities, ...productEntities],
    migrations,
    synchronize: false, // schema changes only through migrations
  };
}

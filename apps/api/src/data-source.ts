import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';

import { databaseOptions } from './database';

/** Used by `pnpm db:migrate` / `db:revert` (TypeORM CLI). */
export default new DataSource(databaseOptions());

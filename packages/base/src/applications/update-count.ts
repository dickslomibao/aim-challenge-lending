import type { EntityManager } from "typeorm";

/**
 * Runs an UPDATE and returns how many rows it changed. On Postgres, TypeORM's `query()` returns
 * `[rows, rowCount]` for UPDATE, not the rows, so a conditional update must read the count.
 */
export async function updateCount(
  q: EntityManager,
  sql: string,
  params: unknown[],
): Promise<number> {
  const [, count] = await q.query<[unknown[], number]>(sql, params);
  return count;
}

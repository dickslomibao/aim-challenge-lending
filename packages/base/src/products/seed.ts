import type { DataSource } from "typeorm";

import { SEED } from "../access/seed";

/** Fixed IDs so tests and demo links stay stable. */
export const PRODUCT_SEED = {
  personalLoan: "30000000-0000-4000-8000-000000000001",
  personalLoanV6: "31000000-0000-4000-8000-000000000001",
} as const;

/** The prototype's add-on rates per month for personal loans, percent. */
export const PERSONAL_LOAN_RATES = {
  A: "1.20",
  B: "1.40",
  C: "1.60",
  D: "1.80",
  E: "2.00",
} as const;

/**
 * The MVP's one product (challenge mechanics 2a): the unsecured Personal loan, published as
 * version 6. Idempotent: inserts what is missing and never overwrites existing rows. Run after
 * `seedAccess`, which creates the tenant and the publisher (Leo).
 */
export async function seedProducts(db: DataSource): Promise<void> {
  await db.transaction(async (q) => {
    await q.query(
      `INSERT INTO products (id, tenant_id, code, name, core_product_code)
       VALUES ($1, $2, 'PL', 'Personal loan', 'CORE-PL-01') ON CONFLICT (id) DO NOTHING`,
      [PRODUCT_SEED.personalLoan, SEED.tenant],
    );
    await q.query(
      `INSERT INTO product_versions (id, product_id, version, status, min_amount, max_amount,
         min_tenor_months, max_tenor_months, channels, secured, effective_from, published_by,
         auto_approve_max_amount)
       VALUES ($1, $2, 6, 'published', 20000.00, 500000.00, 6, 36, ARRAY['mobile', 'web', 'branch'],
         false, '2026-11-01T00:00:00+08:00', $3, 300000.00)
       ON CONFLICT (id) DO NOTHING`,
      [PRODUCT_SEED.personalLoanV6, PRODUCT_SEED.personalLoan, SEED.users.leo],
    );
    // Databases seeded before the limit existed get it once; a limit set later is kept.
    await q.query(
      `UPDATE product_versions SET auto_approve_max_amount = 300000.00
        WHERE id = $1 AND auto_approve_max_amount = 0`,
      [PRODUCT_SEED.personalLoanV6],
    );
    for (const [grade, rate] of Object.entries(PERSONAL_LOAN_RATES)) {
      await q.query(
        `INSERT INTO product_rates (product_version_id, risk_grade, monthly_add_on_rate)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [PRODUCT_SEED.personalLoanV6, grade, rate],
      );
    }
  });
}

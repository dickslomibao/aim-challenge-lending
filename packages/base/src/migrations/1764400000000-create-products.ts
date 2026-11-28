import type { MigrationInterface, QueryRunner } from "typeorm";

/** Loan products, their versions and rates by risk grade (see docs/ERD.md). */
export class CreateProducts1764400000000 implements MigrationInterface {
  name = "CreateProducts1764400000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE products (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        code text NOT NULL CHECK (code ~ '^[A-Z]{2,6}$'),
        name text NOT NULL,
        core_product_code text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT products_tenant_code_unique UNIQUE (tenant_id, code)
      )`);
    await q.query(`
      CREATE TABLE product_versions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        version int NOT NULL CHECK (version > 0),
        status text NOT NULL CHECK (status IN ('draft', 'published', 'superseded')),
        min_amount numeric(15,2) NOT NULL CHECK (min_amount > 0),
        max_amount numeric(15,2) NOT NULL,
        min_tenor_months int NOT NULL CHECK (min_tenor_months > 0),
        max_tenor_months int NOT NULL,
        channels text[] NOT NULL CHECK (cardinality(channels) > 0),
        secured boolean NOT NULL DEFAULT false,
        effective_from timestamptz NOT NULL DEFAULT now(),
        published_by uuid REFERENCES users(id),
        CONSTRAINT product_versions_number_unique UNIQUE (product_id, version),
        CONSTRAINT product_versions_amount_order CHECK (min_amount <= max_amount),
        CONSTRAINT product_versions_tenor_order CHECK (min_tenor_months <= max_tenor_months)
      )`);
    // At most one published version per product.
    await q.query(`
      CREATE UNIQUE INDEX product_versions_one_published
        ON product_versions (product_id) WHERE status = 'published'`);
    await q.query(`
      CREATE TABLE product_rates (
        product_version_id uuid NOT NULL REFERENCES product_versions(id) ON DELETE CASCADE,
        risk_grade char(1) NOT NULL CHECK (risk_grade IN ('A', 'B', 'C', 'D', 'E')),
        monthly_add_on_rate numeric(5,2) NOT NULL CHECK (monthly_add_on_rate > 0 AND monthly_add_on_rate < 100),
        PRIMARY KEY (product_version_id, risk_grade)
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE product_rates`);
    await q.query(`DROP TABLE product_versions`);
    await q.query(`DROP TABLE products`);
  }
}

import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Decision configuration (see docs/ERD.md): reason codes, versioned rule sets with policy rules,
 * scorecard factors, bands and grades; and each product version's auto-approve limit.
 */
export class CreateDecisioning1764500000000 implements MigrationInterface {
  name = "CreateDecisioning1764500000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE reason_codes (
        code text PRIMARY KEY CHECK (code ~ '^[A-Z]+(_[A-Z0-9]+)+$'),
        type text NOT NULL CHECK (type IN ('decline', 'refer', 'override', 'counterOffer')),
        staff_wording text NOT NULL,
        borrower_wording text NOT NULL,
        sort_order int NOT NULL
      )`);
    await q.query(`
      CREATE TABLE rule_sets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        version int NOT NULL CHECK (version > 0),
        status text NOT NULL CHECK (status IN ('draft', 'published', 'superseded')),
        score_base int NOT NULL,
        score_min int NOT NULL,
        score_max int NOT NULL,
        effective_from timestamptz NOT NULL DEFAULT now(),
        published_by uuid REFERENCES users(id),
        CONSTRAINT rule_sets_version_unique UNIQUE (tenant_id, version),
        CONSTRAINT rule_sets_scale_order CHECK (score_min < score_max)
      )`);
    await q.query(`
      CREATE UNIQUE INDEX rule_sets_one_published ON rule_sets (tenant_id) WHERE status = 'published'`);
    await q.query(`
      CREATE TABLE policy_rules (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        rule_set_id uuid NOT NULL REFERENCES rule_sets(id) ON DELETE CASCADE,
        type text NOT NULL CHECK (type IN ('knockout', 'referral')),
        run_order int NOT NULL CHECK (run_order > 0),
        kind text NOT NULL,
        reason_code text NOT NULL REFERENCES reason_codes(code),
        name text NOT NULL,
        passes_when text NOT NULL,
        sources text[] NOT NULL,
        parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
        CONSTRAINT policy_rules_order_unique UNIQUE (rule_set_id, run_order)
      )`);
    await q.query(`
      CREATE TABLE scorecard_factors (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        rule_set_id uuid NOT NULL REFERENCES rule_sets(id) ON DELETE CASCADE,
        line_order int NOT NULL CHECK (line_order > 0),
        factor text NOT NULL,
        factor_name text NOT NULL,
        sources text[] NOT NULL,
        when_label text NOT NULL,
        condition jsonb NOT NULL DEFAULT '{}'::jsonb,
        points int NOT NULL,
        per_year boolean NOT NULL DEFAULT false,
        CONSTRAINT scorecard_factors_order_unique UNIQUE (rule_set_id, line_order)
      )`);
    await q.query(`
      CREATE TABLE score_bands (
        rule_set_id uuid NOT NULL REFERENCES rule_sets(id) ON DELETE CASCADE,
        outcome text NOT NULL CHECK (outcome IN ('decline', 'refer', 'autoApprove')),
        min_score int,
        max_score int,
        PRIMARY KEY (rule_set_id, outcome),
        CONSTRAINT score_bands_order CHECK (min_score IS NULL OR max_score IS NULL OR min_score <= max_score)
      )`);
    await q.query(`
      CREATE TABLE risk_grades (
        rule_set_id uuid NOT NULL REFERENCES rule_sets(id) ON DELETE CASCADE,
        grade char(1) NOT NULL CHECK (grade IN ('A', 'B', 'C', 'D', 'E')),
        min_score int,
        max_score int,
        PRIMARY KEY (rule_set_id, grade),
        CONSTRAINT risk_grades_order CHECK (min_score IS NULL OR max_score IS NULL OR min_score <= max_score)
      )`);
    // Per product, as in the prototype: above it an auto-approve score is referred instead.
    await q.query(`
      ALTER TABLE product_versions
        ADD COLUMN auto_approve_max_amount numeric(15,2) NOT NULL DEFAULT 0
          CHECK (auto_approve_max_amount >= 0)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE product_versions DROP COLUMN auto_approve_max_amount`);
    await q.query(`DROP TABLE risk_grades`);
    await q.query(`DROP TABLE score_bands`);
    await q.query(`DROP TABLE scorecard_factors`);
    await q.query(`DROP TABLE policy_rules`);
    await q.query(`DROP TABLE rule_sets`);
    await q.query(`DROP TABLE reason_codes`);
  }
}

import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Audit log (LND-PLT-004, see docs/ERD.md): one append-only, hash-chained row per user, system or
 * configuration action, per bank. The rule below is a constraint (what may never happen): rows
 * are never updated or deleted. Recording, sequence numbers and hashes are the service's job.
 */
export class CreateAuditEvents1764730000000 implements MigrationInterface {
  name = "CreateAuditEvents1764730000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE audit_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id),
        seq bigint NOT NULL CHECK (seq > 0),
        at timestamptz NOT NULL,
        actor_id uuid REFERENCES users(id),
        actor_name text,
        category text NOT NULL CHECK (category IN ('application', 'user', 'simulator', 'sign_in')),
        action text NOT NULL,
        entity_type text NOT NULL,
        entity_id text NOT NULL,
        entity_label text NOT NULL,
        detail jsonb NOT NULL DEFAULT '{}',
        prev_hash text,
        hash text NOT NULL,
        CONSTRAINT audit_events_one_per_seq UNIQUE (tenant_id, seq),
        CONSTRAINT audit_events_chain_starts CHECK ((seq = 1) = (prev_hash IS NULL))
      )`);
    await q.query(
      `CREATE INDEX audit_events_by_category ON audit_events (tenant_id, category, seq DESC)`,
    );
    await q.query(`
      CREATE OR REPLACE FUNCTION audit_events_refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'audit_events is append-only: % is not allowed', TG_OP
          USING ERRCODE = 'insufficient_privilege';
      END $$`);
    await q.query(`
      CREATE TRIGGER audit_events_append_only BEFORE UPDATE OR DELETE ON audit_events
        FOR EACH ROW EXECUTE FUNCTION audit_events_refuse_change()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE audit_events`);
    await q.query(`DROP FUNCTION IF EXISTS audit_events_refuse_change()`);
  }
}

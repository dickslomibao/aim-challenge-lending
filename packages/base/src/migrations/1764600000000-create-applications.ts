import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Loan applications (see docs/ERD.md): seeded applicants, applications with their consents,
 * the automated decision record, and the activity history.
 */
export class CreateApplications1764600000000 implements MigrationInterface {
  name = "CreateApplications1764600000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE applicants (
        id uuid PRIMARY KEY,
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        full_name text NOT NULL,
        date_of_birth date NOT NULL,
        employer text NOT NULL
      )`);
    await q.query(`CREATE SEQUENCE application_reference_seq START 1001`);
    await q.query(`
      CREATE TABLE applications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        reference text NOT NULL UNIQUE DEFAULT ('APP-' || nextval('application_reference_seq')),
        applicant_id uuid NOT NULL REFERENCES applicants(id),
        product_version_id uuid NOT NULL REFERENCES product_versions(id),
        amount numeric(15,2) NOT NULL CHECK (amount > 0),
        tenor_months int NOT NULL CHECK (tenor_months > 0),
        purpose text NOT NULL,
        monthly_income numeric(15,2) NOT NULL CHECK (monthly_income > 0),
        consent_credit_check boolean NOT NULL CHECK (consent_credit_check),
        consent_data_processing boolean NOT NULL CHECK (consent_data_processing),
        consent_terms_version text NOT NULL,
        consented_at timestamptz NOT NULL,
        status text NOT NULL CHECK (status IN ('approved', 'referred', 'declined')),
        created_by uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        submit_key uuid NOT NULL,
        CONSTRAINT applications_submit_key_unique UNIQUE (created_by, submit_key)
      )`);
    // Owned by the column, so dropping the table drops the sequence too.
    await q.query(`ALTER SEQUENCE application_reference_seq OWNED BY applications.reference`);
    await q.query(
      `CREATE INDEX applications_tenant_created ON applications (tenant_id, created_at DESC)`,
    );
    await q.query(`
      CREATE TABLE decisions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
        rule_set_id uuid NOT NULL REFERENCES rule_sets(id),
        rule_set_version int NOT NULL,
        outcome text NOT NULL CHECK (outcome IN ('approved', 'referred', 'declined')),
        score int,
        grade char(1) CHECK (grade IN ('A', 'B', 'C', 'D', 'E')),
        band text CHECK (band IN ('decline', 'refer', 'autoApprove')),
        rate numeric(5,2),
        monthly_payment numeric(15,2),
        reason_codes text[] NOT NULL DEFAULT '{}',
        unavailable text[] NOT NULL DEFAULT '{}',
        inputs jsonb NOT NULL,
        rule_results jsonb NOT NULL,
        score_lines jsonb NOT NULL,
        decided_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT decisions_terms_when_approved CHECK (
          (outcome = 'approved') = (rate IS NOT NULL AND monthly_payment IS NOT NULL))
      )`);
    await q.query(`
      CREATE TABLE application_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
        at timestamptz NOT NULL DEFAULT clock_timestamp(),
        actor_id uuid REFERENCES users(id),
        action text NOT NULL CHECK (action IN ('submitted', 'decided')),
        detail jsonb NOT NULL DEFAULT '{}'::jsonb
      )`);
    await q.query(
      `CREATE INDEX application_events_by_application ON application_events (application_id, at)`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE application_events`);
    await q.query(`DROP TABLE decisions`);
    await q.query(`DROP TABLE applications`); // drops its owned reference sequence
    await q.query(`DROP TABLE applicants`);
  }
}

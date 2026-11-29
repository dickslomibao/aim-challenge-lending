import type { MigrationInterface, QueryRunner } from "typeorm";

const STATUSES_BEFORE = `'approved', 'referred', 'declined'`;
const STATUSES = `${STATUSES_BEFORE}, 'signed', 'booking_requested', 'booking_failed', 'booked'`;
const ACTIONS_BEFORE = `'submitted', 'decided'`;
const ACTIONS = `${ACTIONS_BEFORE}, 'signed', 'signature_failed', 'booking_requested', 'booking_failed', 'booked'`;

/**
 * After approval (see docs/ERD.md): the signed loan agreement and the booking in core with
 * maker-checker. Widens the application status and history action checks.
 */
export class CreateBookings1764700000000 implements MigrationInterface {
  name = "CreateBookings1764700000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE applications DROP CONSTRAINT applications_status_check`);
    await q.query(
      `ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK (status IN (${STATUSES}))`,
    );
    await q.query(`ALTER TABLE application_events DROP CONSTRAINT application_events_action_check`);
    await q.query(
      `ALTER TABLE application_events ADD CONSTRAINT application_events_action_check CHECK (action IN (${ACTIONS}))`,
    );
    await q.query(`
      CREATE TABLE loan_agreements (
        application_id uuid PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
        disclosure jsonb NOT NULL,
        document_hash char(64) NOT NULL,
        envelope_id text NOT NULL,
        certificate text NOT NULL,
        signed_at timestamptz NOT NULL,
        sent_by uuid NOT NULL REFERENCES users(id)
      )`);
    await q.query(`
      CREATE TABLE bookings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
        status text NOT NULL CHECK (status IN ('requested', 'failed', 'booked')),
        disbursement_account text NOT NULL,
        requested_by uuid NOT NULL REFERENCES users(id),
        requested_at timestamptz NOT NULL DEFAULT now(),
        checked_by uuid REFERENCES users(id),
        core_account_number text,
        disbursement_reference text,
        failure_reason text CHECK (failure_reason IN ('outage', 'timeout')),
        booked_at timestamptz,
        CONSTRAINT bookings_checker_not_maker CHECK (checked_by IS NULL OR checked_by <> requested_by),
        CONSTRAINT bookings_booked_complete CHECK (
          status <> 'booked' OR (core_account_number IS NOT NULL
            AND disbursement_reference IS NOT NULL AND booked_at IS NOT NULL))
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE bookings`);
    await q.query(`DROP TABLE loan_agreements`);
    await q.query(`DELETE FROM application_events WHERE action NOT IN (${ACTIONS_BEFORE})`);
    await q.query(`ALTER TABLE application_events DROP CONSTRAINT application_events_action_check`);
    await q.query(
      `ALTER TABLE application_events ADD CONSTRAINT application_events_action_check CHECK (action IN (${ACTIONS_BEFORE}))`,
    );
    // Cases past approval go back to their decided outcome.
    await q.query(
      `UPDATE applications a SET status = d.outcome FROM decisions d
        WHERE d.application_id = a.id AND a.status NOT IN (${STATUSES_BEFORE})`,
    );
    await q.query(`ALTER TABLE applications DROP CONSTRAINT applications_status_check`);
    await q.query(
      `ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK (status IN (${STATUSES_BEFORE}))`,
    );
  }
}

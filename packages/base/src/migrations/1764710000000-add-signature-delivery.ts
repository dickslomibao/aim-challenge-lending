import type { MigrationInterface, QueryRunner } from "typeorm";

const ACTIONS_BEFORE = `'submitted', 'decided', 'signed', 'signature_failed', 'booking_requested', 'booking_failed', 'booked'`;
const ACTIONS = `${ACTIONS_BEFORE}, 'sent_for_signature'`;

/**
 * How the disclosure was sent to the borrower for e-signature (see docs/ERD.md): applicant
 * contact details, the channel and address on the agreement, and a `sent_for_signature` event.
 */
export class AddSignatureDelivery1764710000000 implements MigrationInterface {
  name = "AddSignatureDelivery1764710000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE applicants ADD COLUMN email text, ADD COLUMN mobile text`);
    // Nullable: agreements signed before this migration have no recorded channel.
    await q.query(`
      ALTER TABLE loan_agreements
        ADD COLUMN channel text CHECK (channel IN ('email', 'sms', 'in_branch')),
        ADD COLUMN sent_to text,
        ADD COLUMN sent_at timestamptz`);
    await q.query(`ALTER TABLE application_events DROP CONSTRAINT application_events_action_check`);
    await q.query(
      `ALTER TABLE application_events ADD CONSTRAINT application_events_action_check CHECK (action IN (${ACTIONS}))`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM application_events WHERE action = 'sent_for_signature'`);
    await q.query(`ALTER TABLE application_events DROP CONSTRAINT application_events_action_check`);
    await q.query(
      `ALTER TABLE application_events ADD CONSTRAINT application_events_action_check CHECK (action IN (${ACTIONS_BEFORE}))`,
    );
    await q.query(
      `ALTER TABLE loan_agreements DROP COLUMN sent_at, DROP COLUMN sent_to, DROP COLUMN channel`,
    );
    await q.query(`ALTER TABLE applicants DROP COLUMN mobile, DROP COLUMN email`);
  }
}

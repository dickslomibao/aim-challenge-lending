import type { MigrationInterface, QueryRunner } from "typeorm";

const STATUSES_BEFORE = `'approved', 'referred', 'declined', 'signed', 'booking_requested', 'booking_failed', 'booked'`;
const STATUSES = `${STATUSES_BEFORE}, 'recommended'`;
const ACTIONS_BEFORE = `'submitted', 'decided', 'signed', 'signature_failed', 'booking_requested', 'booking_failed', 'booked', 'sent_for_signature'`;
const ACTIONS = `${ACTIONS_BEFORE}, 'info_requested', 'info_received', 'recommended', 'approval_approved', 'approval_declined', 'approval_returned'`;

/**
 * Referral review (see docs/ERD.md): one row per recommendation round on a referred case, with
 * the approver's decision on it. Rounds are never overwritten or deleted: a Return keeps the round
 * with its reason, and the officer's next recommendation is a new round. Widens the status and
 * action checks.
 */
export class CreateRecommendations1764720000000 implements MigrationInterface {
  name = "CreateRecommendations1764720000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE applications DROP CONSTRAINT applications_status_check`);
    await q.query(
      `ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK (status IN (${STATUSES}))`,
    );
    await q.query(`ALTER TABLE application_events DROP CONSTRAINT application_events_action_check`);
    await q.query(
      `ALTER TABLE application_events ADD CONSTRAINT application_events_action_check CHECK (action IN (${ACTIONS}))`,
    );
    // The account the borrower chose for the disbursement; booking uses it, staff do not type it.
    await q.query(`ALTER TABLE applicants ADD COLUMN disbursement_account text`);
    // The system sends the disclosure on approval, so the agreement may have no staff sender.
    await q.query(`ALTER TABLE loan_agreements ALTER COLUMN sent_by DROP NOT NULL`);
    await q.query(`
      CREATE TABLE recommendations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
        round int NOT NULL CHECK (round > 0),
        outcome text NOT NULL CHECK (outcome IN ('approve', 'counter_offer', 'decline')),
        amount numeric(15,2) CHECK (amount > 0),
        tenor_months int CHECK (tenor_months > 0),
        rate numeric(5,2),
        monthly_payment numeric(15,2),
        reason_code text NOT NULL REFERENCES reason_codes(code),
        note text NOT NULL CHECK (char_length(note) BETWEEN 1 AND 500),
        recommended_by uuid NOT NULL REFERENCES users(id),
        recommended_at timestamptz NOT NULL DEFAULT now(),
        decision text CHECK (decision IN ('approved', 'declined', 'returned')),
        decided_by uuid REFERENCES users(id),
        decided_at timestamptz,
        decision_note text,
        CONSTRAINT recommendations_one_per_round UNIQUE (application_id, round),
        CONSTRAINT recommendations_terms_unless_decline CHECK (
          (outcome = 'decline') = (amount IS NULL AND tenor_months IS NULL AND rate IS NULL
            AND monthly_payment IS NULL)),
        CONSTRAINT recommendations_decider_not_recommender CHECK (
          decided_by IS NULL OR decided_by <> recommended_by),
        CONSTRAINT recommendations_return_has_reason CHECK (
          decision IS DISTINCT FROM 'returned' OR char_length(decision_note) > 0)
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE recommendations`);
    await q.query(
      `UPDATE loan_agreements g SET sent_by = a.created_by FROM applications a
        WHERE a.id = g.application_id AND g.sent_by IS NULL`,
    );
    await q.query(`ALTER TABLE loan_agreements ALTER COLUMN sent_by SET NOT NULL`);
    await q.query(`ALTER TABLE applicants DROP COLUMN IF EXISTS disbursement_account`);
    await q.query(
      `DELETE FROM application_events WHERE action IN ('info_requested', 'info_received', 'recommended', 'approval_approved', 'approval_declined', 'approval_returned')`,
    );
    await q.query(`ALTER TABLE application_events DROP CONSTRAINT application_events_action_check`);
    await q.query(
      `ALTER TABLE application_events ADD CONSTRAINT application_events_action_check CHECK (action IN (${ACTIONS_BEFORE}))`,
    );
    await q.query(`UPDATE applications SET status = 'referred' WHERE status = 'recommended'`);
    await q.query(`ALTER TABLE applications DROP CONSTRAINT applications_status_check`);
    await q.query(
      `ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK (status IN (${STATUSES_BEFORE}))`,
    );
  }
}

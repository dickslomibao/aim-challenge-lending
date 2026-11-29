import { Inject, Injectable, Logger } from "@nestjs/common";
import { HttpStatus } from "@nestjs/common";
import {
  CORE_LOAN_BOOKING,
  CoreUnavailableError,
  E_SIGNATURE,
  SIGNATURE_CHANNELS,
  type SignatureChannel,
  type CoreLoanBooking,
  type ESignature,
} from "@whitebank/contracts";
import { ProblemException, problems, type Principal } from "@whitebank/core";
import { DataSource, type EntityManager } from "typeorm";

import { readCoreTimeoutMs, readESignTimeoutMs, withDeadline } from "../common/deadline";
import { ApplicationsService, type ApplicationDetail } from "./applications.service";
import { buildDisclosure, disclosureHash, sameTerms, type Disclosure } from "./disclosure";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCOUNT = /^\d{10,16}$/;

type CaseRow = {
  id: string;
  reference: string;
  status: string;
  applicant_id: string;
  applicant_name: string;
  applicant_email: string | null;
  applicant_mobile: string | null;
  amount: string;
  tenor_months: number;
  terms_version: string;
  core_product_code: string;
  outcome: string;
  rate: string | null;
  monthly_payment: string | null;
};

type BookingRow = {
  id: string;
  status: "requested" | "failed" | "booked";
  disbursement_account: string;
  requested_by: string;
  core_account_number: string | null;
};

/**
 * Runs an UPDATE and returns how many rows it changed. On Postgres, TypeORM's `query()` returns
 * `[rows, rowCount]` for UPDATE, not the rows, so a conditional update must read the count.
 */
async function updateCount(q: EntityManager, sql: string, params: unknown[]): Promise<number> {
  const [, count] = await q.query<[unknown[], number]>(sql, params);
  return count;
}

const notSignable = () =>
  problems.conflict("not_signable", "Only an approved, unsigned application can be signed.");
const notBookable = (detail: string) => problems.conflict("not_bookable", detail);

/**
 * F1 steps 4–6 after approval: acceptance and e-signature, booking with maker-checker, and the
 * loan account and disbursement in core (spec "Acceptance and e-signature", "Booking with
 * maker-checker", "Booking survives a core failure"). Each state change is a conditional update
 * in one transaction with its rows and history event.
 */
@Injectable()
export class BookingService {
  private readonly log = new Logger(BookingService.name);
  private readonly esignTimeoutMs = readESignTimeoutMs();
  private readonly coreTimeoutMs = readCoreTimeoutMs();

  constructor(
    private readonly db: DataSource,
    private readonly applications: ApplicationsService,
    @Inject(E_SIGNATURE) private readonly esign: ESignature,
    @Inject(CORE_LOAN_BOOKING) private readonly core: CoreLoanBooking,
  ) {}

  /**
   * Sends the approved offer's disclosure for the borrower's acceptance and e-signature by the
   * channel the officer chose: a link by email or SMS to the applicant's contact, or in branch.
   */
  async sign(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const raw =
      body && typeof body === "object" ? (body as Record<string, unknown>).channel : undefined;
    if (raw === undefined || raw === null || raw === "")
      throw problems.validation([{ field: "channel", code: "required" }]);
    const channel = SIGNATURE_CHANNELS.find((ch) => ch === raw);
    if (!channel) throw problems.validation([{ field: "channel", code: "channel_invalid" }]);

    const c = await this.load(me.tenantId, id);
    if (c.status !== "approved") throw notSignable();
    const to = this.destination(c, channel);
    const disclosure = this.decidedTerms(c);
    const documentHash = disclosureHash(disclosure);

    let signature;
    try {
      signature = await withDeadline(
        this.esign.requestSignature({
          requestKey: c.id,
          signerName: c.applicant_name,
          documentTitle: `Disclosure statement ${c.reference}`,
          documentHash,
          delivery: { channel, to },
        }),
        this.esignTimeoutMs,
      );
    } catch (error) {
      if (!(error instanceof CoreUnavailableError)) throw error;
      this.log.warn(`E-signature unavailable (${error.reason}) for ${c.reference}.`);
      await this.event(this.db.manager, c.id, me.id, "signature_failed", {
        reason: error.reason,
        channel,
        to,
      });
      throw problems.unavailable(
        "esign_unavailable",
        "The e-signature service is unavailable. The offer stays approved; send it again later.",
      );
    }

    await this.db.transaction(async (q) => {
      await this.move(q, c.id, ["approved"], "signed", notSignable);
      await q.query(
        `INSERT INTO loan_agreements (application_id, disclosure, document_hash, envelope_id,
           certificate, signed_at, sent_by, channel, sent_to, sent_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())`,
        [
          c.id,
          JSON.stringify(disclosure),
          documentHash,
          signature.envelopeId,
          signature.certificate,
          signature.signedAt,
          me.id,
          channel,
          to,
        ],
      );
      // Two entries: the officer sent it, then the borrower (not a staff user) signed it.
      await this.event(q, c.id, me.id, "sent_for_signature", { channel, to });
      await this.event(q, c.id, null, "signed", {
        envelopeId: signature.envelopeId,
        signerName: c.applicant_name,
      });
    });
    return this.applications.get(me.tenantId, c.id);
  }

  /** Maker: pre-booking checklist, then a booking request to the borrower's account. */
  async request(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const raw =
      body && typeof body === "object"
        ? (body as Record<string, unknown>).disbursementAccount
        : undefined;
    if (raw === undefined || raw === null || raw === "")
      throw problems.validation([{ field: "disbursementAccount", code: "required" }]);
    if (typeof raw !== "string" || !ACCOUNT.test(raw))
      throw problems.validation([{ field: "disbursementAccount", code: "account_invalid" }]);

    const c = await this.load(me.tenantId, id);
    if (c.status !== "signed")
      throw notBookable("Only a signed application can be sent for booking.");
    const [agreement] = await this.db.query<{ disclosure: Disclosure }[]>(
      `SELECT disclosure FROM loan_agreements WHERE application_id = $1`,
      [c.id],
    );
    // Checklist (LND-BKG-001): approved, signed, and signed terms equal to the decided terms.
    if (
      c.outcome !== "approved" ||
      !agreement ||
      !sameTerms(agreement.disclosure, this.decidedTerms(c))
    )
      throw notBookable("The pre-booking checklist did not pass.");

    await this.db.transaction(async (q) => {
      await this.move(q, c.id, ["signed"], "booking_requested", () =>
        notBookable("Only a signed application can be sent for booking."),
      );
      await q.query(
        `INSERT INTO bookings (application_id, status, disbursement_account, requested_by)
         VALUES ($1, 'requested', $2, $3)`,
        [c.id, raw, me.id],
      );
      await this.event(q, c.id, me.id, "booking_requested", { disbursementAccount: raw });
    });
    return this.applications.get(me.tenantId, c.id);
  }

  /**
   * Checker: opens the loan account in core and disburses, with the booking id as the
   * idempotency key on every call, so a retry after a failure never books twice.
   */
  async release(me: Principal, id: string): Promise<ApplicationDetail> {
    const c = await this.load(me.tenantId, id);
    const [booking] = await this.db.query<BookingRow[]>(
      `SELECT id, status, disbursement_account, requested_by, core_account_number
         FROM bookings WHERE application_id = $1`,
      [c.id],
    );
    if (!booking || !["booking_requested", "booking_failed"].includes(c.status))
      throw notBookable("Only a requested or failed booking can be released.");
    if (booking.requested_by === me.id)
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        "maker_checker",
        "Forbidden",
        "A second person must check this booking; you requested it.",
      );

    const [{ disclosure }] = await this.db.query<{ disclosure: Disclosure }[]>(
      `SELECT disclosure FROM loan_agreements WHERE application_id = $1`,
      [c.id],
    );
    let accountNumber = booking.core_account_number;
    let reference: string;
    try {
      if (!accountNumber) {
        ({ accountNumber } = await withDeadline(
          this.core.openLoanAccount({
            key: booking.id,
            customerId: c.applicant_id,
            coreProductCode: c.core_product_code,
            amount: disclosure.amount,
            tenorMonths: disclosure.tenorMonths,
            rate: disclosure.rate,
            monthlyPayment: disclosure.monthlyPayment,
          }),
          this.coreTimeoutMs,
        ));
        await this.db.query(`UPDATE bookings SET core_account_number = $2 WHERE id = $1`, [
          booking.id,
          accountNumber,
        ]);
      }
      ({ reference } = await withDeadline(
        this.core.disburse({
          key: booking.id,
          accountNumber,
          amount: disclosure.amount,
          toAccount: booking.disbursement_account,
        }),
        this.coreTimeoutMs,
      ));
    } catch (error) {
      if (!(error instanceof CoreUnavailableError)) throw error;
      this.log.warn(`Core booking unavailable (${error.reason}) for ${c.reference}.`);
      const recorded = await this.db.transaction(async (q) => {
        const failed = await updateCount(
          q,
          `UPDATE bookings SET status = 'failed', failure_reason = $2, checked_by = $3
            WHERE id = $1 AND status <> 'booked'`,
          [booking.id, error.reason, me.id],
        );
        // A concurrent release booked it meanwhile: no failure to record on a booked case.
        if (!failed) return false;
        await q.query(
          `UPDATE applications SET status = 'booking_failed'
            WHERE id = $1 AND status IN ('booking_requested', 'booking_failed')`,
          [c.id],
        );
        await this.event(q, c.id, me.id, "booking_failed", {
          reason: error.reason,
          step: accountNumber ? "disbursement" : "account",
        });
        return true;
      });
      if (!recorded) return this.applications.get(me.tenantId, c.id);
      throw problems.unavailable(
        "core_unavailable",
        "Core banking is unavailable. Nothing was booked twice; release the booking again later.",
      );
    }

    await this.db.transaction(async (q) => {
      const done = await updateCount(
        q,
        `UPDATE bookings SET status = 'booked', checked_by = $2, core_account_number = $3,
                disbursement_reference = $4, failure_reason = NULL, booked_at = now()
          WHERE id = $1 AND status <> 'booked'`,
        [booking.id, me.id, accountNumber, reference],
      );
      // A concurrent release with the same key already finished: nothing more to record.
      if (!done) return;
      await q.query(`UPDATE applications SET status = 'booked' WHERE id = $1`, [c.id]);
      await this.event(q, c.id, me.id, "booked", {
        accountNumber,
        disbursementReference: reference,
      });
    });
    return this.applications.get(me.tenantId, c.id);
  }

  /** Where the signing link goes; 400 when the applicant has no contact for that channel. */
  private destination(c: CaseRow, channel: SignatureChannel): string | null {
    if (channel === "in_branch") return null;
    const to = channel === "email" ? c.applicant_email : c.applicant_mobile;
    if (!to) throw problems.validation([{ field: "channel", code: "contact_missing" }]);
    return to;
  }

  private decidedTerms(c: CaseRow): Disclosure {
    if (!c.rate || !c.monthly_payment) throw notSignable();
    return buildDisclosure({
      amount: c.amount,
      tenorMonths: c.tenor_months,
      rate: c.rate,
      monthlyPayment: c.monthly_payment,
      termsVersion: c.terms_version,
    });
  }

  private async load(tenantId: string, id: string): Promise<CaseRow> {
    if (!UUID.test(id)) throw problems.notFound("Application");
    const [row] = await this.db.query<CaseRow[]>(
      `SELECT a.id, a.reference, a.status, ap.id AS applicant_id, ap.full_name AS applicant_name,
              ap.email AS applicant_email, ap.mobile AS applicant_mobile,
              a.amount::text AS amount, a.tenor_months, a.consent_terms_version AS terms_version,
              p.core_product_code, d.outcome, d.rate::text AS rate,
              d.monthly_payment::text AS monthly_payment
         FROM applications a
         JOIN applicants ap ON ap.id = a.applicant_id
         JOIN product_versions v ON v.id = a.product_version_id
         JOIN products p ON p.id = v.product_id
         JOIN decisions d ON d.application_id = a.id
        WHERE a.id = $1 AND a.tenant_id = $2`,
      [id, tenantId],
    );
    if (!row) throw problems.notFound("Application");
    return row;
  }

  /** Moves the status only from an expected one, so two clicks cannot move a case twice. */
  private async move(
    q: EntityManager,
    id: string,
    from: string[],
    to: string,
    refused: () => Error,
  ): Promise<void> {
    const moved = await updateCount(
      q,
      `UPDATE applications SET status = $2 WHERE id = $1 AND status = ANY($3)`,
      [id, to, from],
    );
    if (!moved) throw refused();
  }

  private event(
    q: EntityManager,
    id: string,
    actorId: string | null,
    action: string,
    detail: Record<string, unknown>,
  ) {
    return q.query(
      `INSERT INTO application_events (application_id, actor_id, action, detail)
       VALUES ($1, $2, $3, $4)`,
      [id, actorId, action, JSON.stringify(detail)],
    );
  }
}

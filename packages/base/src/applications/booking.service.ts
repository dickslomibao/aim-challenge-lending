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

import { CLOCK, type Clock } from "../common/clock";
import { readCoreTimeoutMs, readESignTimeoutMs, withDeadline } from "../common/deadline";
import { ApplicationsService, type ApplicationDetail } from "./applications.service";
import { disclosureHash, sameTerms, type Disclosure } from "./disclosure";
import { OFFER_COLUMNS, OFFER_JOIN, offeredDisclosure, type OfferRow } from "./offer-terms";
import { ApplicationEvents } from "./application-events";
import { isWellFormed, reconcile, totalsOf, type ScheduleView } from "./schedule";
import { updateCount } from "./update-count";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCOUNT = /^\d{10,16}$/;

type CaseRow = OfferRow & {
  id: string;
  reference: string;
  status: string;
  applicant_id: string;
  applicant_name: string;
  applicant_email: string | null;
  applicant_mobile: string | null;
  applicant_disbursement_account: string | null;
  terms_version: string;
  core_product_code: string;
};

type BookingRow = {
  id: string;
  status: "requested" | "failed" | "booked";
  disbursement_account: string;
  requested_by: string;
  core_account_number: string | null;
};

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
    private readonly events: ApplicationEvents,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * F1 step 4, automatic: right after an approval (auto-approval at submit, or an approver's
   * approval) the disclosure goes to the borrower for acceptance and e-signature, by email if
   * the applicant has one, else SMS, else in branch. Sent by the system, so no staff actor. An
   * e-signature outage never undoes the approval: the case stays approved, the failure is in the
   * history, and the officer can retry.
   */
  async sendOnApproval(tenantId: string, id: string): Promise<void> {
    const c = await this.load(tenantId, id);
    if (c.status !== "approved" || !offeredDisclosure(c, c.terms_version)) return;
    const channel = this.autoChannel(c);
    try {
      await this.send(c, channel, this.destination(c, channel), null);
    } catch (error) {
      // An outage is recorded by send(); a concurrent send that won the race is fine too.
      if (error instanceof ProblemException) return;
      throw error;
    }
  }

  /**
   * Retry after an automatic send failed (the case is still approved): the officer sends again,
   * by a channel they choose or the automatic one.
   */
  async sign(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const raw =
      body && typeof body === "object" ? (body as Record<string, unknown>).channel : undefined;
    let chosen: SignatureChannel | undefined;
    if (raw !== undefined && raw !== null && raw !== "") {
      chosen = SIGNATURE_CHANNELS.find((ch) => ch === raw);
      if (!chosen) throw problems.validation([{ field: "channel", code: "channel_invalid" }]);
    }
    const c = await this.load(me.tenantId, id);
    if (c.status !== "approved") throw notSignable();
    const channel = chosen ?? this.autoChannel(c);
    await this.send(c, channel, this.destination(c, channel), me.id);
    return this.applications.get(me.tenantId, c.id);
  }

  /** Email if the applicant has one, else SMS, else in branch. */
  private autoChannel(c: CaseRow): SignatureChannel {
    if (c.applicant_email) return "email";
    if (c.applicant_mobile) return "sms";
    return "in_branch";
  }

  /**
   * Sends the offered terms through the e-signature port; `sentBy` is the officer on a retry and
   * null when the system sent it on approval. Records the agreement and two history entries
   * (sent, then signed by the borrower), or the failure.
   */
  private async send(
    c: CaseRow,
    channel: SignatureChannel,
    to: string | null,
    sentBy: string | null,
  ): Promise<void> {
    const disclosure = this.offeredTerms(c);
    const documentHash = disclosureHash(disclosure);
    const automatic = sentBy === null;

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
      // Its own transaction: the failure and its audit event commit together.
      await this.db.transaction((q) =>
        this.events.write(q, c.id, sentBy, "signature_failed", {
          reason: error.reason,
          channel,
          to,
          automatic,
        }),
      );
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
          sentBy,
          channel,
          to,
        ],
      );
      // Two entries: it was sent (by the system on approval, or the officer on a retry), then the
      // borrower, who is not a staff user, signed it.
      await this.events.write(q, c.id, sentBy, "sent_for_signature", { channel, to, automatic });
      await this.events.write(q, c.id, null, "signed", {
        envelopeId: signature.envelopeId,
        signerName: c.applicant_name,
      });
    });
  }

  /** Maker: pre-booking checklist, then a booking request to the borrower's account. */
  async request(me: Principal, id: string): Promise<ApplicationDetail> {
    const c = await this.load(me.tenantId, id);
    if (c.status !== "signed")
      throw notBookable("Only a signed application can be sent for booking.");
    // The borrower chose the account (PRD: "money arrives in the chosen account"); loan
    // operations checks it, never types it.
    const raw = c.applicant_disbursement_account;
    if (!raw || !ACCOUNT.test(raw))
      throw notBookable("The applicant has no valid disbursement account on file.");
    const [agreement] = await this.db.query<{ disclosure: Disclosure }[]>(
      `SELECT disclosure FROM loan_agreements WHERE application_id = $1`,
      [c.id],
    );
    // Checklist (LND-BKG-001): an offer exists (auto-approval or approved recommendation), it is
    // signed, and the signed terms equal the offered terms.
    const offer = offeredDisclosure(c, c.terms_version);
    if (!offer || !agreement || !sameTerms(agreement.disclosure, offer))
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
      await this.events.write(q, c.id, me.id, "booking_requested", { disbursementAccount: raw });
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
            // Due dates count from the booking day (the bank's calendar).
            valueDate: this.clock.today(),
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
        await this.events.write(q, c.id, me.id, "booking_failed", {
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
      await this.events.write(q, c.id, me.id, "booked", {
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

  /** The offered terms to sign (approved recommendation, else the decision); 409 when none. */
  private offeredTerms(c: CaseRow): Disclosure {
    const offer = offeredDisclosure(c, c.terms_version);
    if (!offer) throw notSignable();
    return offer;
  }

  /**
   * The booked loan's repayment schedule, read live from core (PRD P2: lending stores no copy),
   * checked against the signed disclosure (spec "Schedule API").
   */
  async schedule(me: Principal, id: string): Promise<ScheduleView> {
    const c = await this.load(me.tenantId, id);
    const [row] = await this.db.query<
      { core_account_number: string | null; disclosure: Disclosure }[]
    >(
      `SELECT b.core_account_number, g.disclosure
         FROM bookings b JOIN loan_agreements g ON g.application_id = b.application_id
        WHERE b.application_id = $1`,
      [c.id],
    );
    if (c.status !== "booked" || !row?.core_account_number)
      throw problems.conflict("not_booked", "Only a booked loan has a repayment schedule.");
    let instalments: Awaited<ReturnType<CoreLoanBooking["getSchedule"]>>;
    try {
      instalments = await withDeadline(
        this.core.getSchedule(row.core_account_number),
        this.coreTimeoutMs,
      );
    } catch (error) {
      if (!(error instanceof CoreUnavailableError)) throw error;
      instalments = null;
      this.log.warn(
        `Core banking unavailable (${error.reason}) reading the schedule of ${c.reference}.`,
      );
    }
    // Core is another system: an answer that is not a list of well-formed instalments counts as
    // core being unavailable, never as a 500 from the arithmetic below.
    if (instalments && !isWellFormed(instalments)) {
      this.log.warn(`Core banking sent a malformed schedule for ${c.reference}.`);
      instalments = null;
    }
    if (!instalments)
      throw problems.unavailable(
        "core_unavailable",
        "Core banking is unavailable, so the repayment schedule can't be read right now. Try again later.",
      );
    return {
      accountNumber: row.core_account_number,
      readAt: new Date().toISOString(),
      instalments,
      totals: totalsOf(instalments),
      reconciled: reconcile(instalments, row.disclosure),
    };
  }

  private async load(tenantId: string, id: string): Promise<CaseRow> {
    if (!UUID.test(id)) throw problems.notFound("Application");
    const [row] = await this.db.query<CaseRow[]>(
      `SELECT a.id, a.reference, a.status, ap.id AS applicant_id, ap.full_name AS applicant_name,
              ap.email AS applicant_email, ap.mobile AS applicant_mobile,
              ap.disbursement_account AS applicant_disbursement_account,
              a.consent_terms_version AS terms_version, p.core_product_code, ${OFFER_COLUMNS}
         FROM applications a
         JOIN applicants ap ON ap.id = a.applicant_id
         JOIN product_versions v ON v.id = a.product_version_id
         JOIN products p ON p.id = v.product_id
         JOIN decisions d ON d.application_id = a.id
         ${OFFER_JOIN}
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
}

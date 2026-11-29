import { HttpStatus, Injectable } from "@nestjs/common";
import {
  ProblemException,
  problems,
  type Principal,
  type ProblemFieldError,
} from "@whitebank/core";
import Decimal from "decimal.js";
import { DataSource, type EntityManager } from "typeorm";

import { addOnMonthlyPayment } from "../decisioning/scorecard";
import {
  ApplicationsService,
  type ApplicationDetail,
  type RecommendationOutcome,
} from "./applications.service";
import { INFO_ITEMS, infoRequestsFrom, outstandingItems, type InfoItem } from "./info-items";
import { BookingService } from "./booking.service";
import { updateCount } from "./update-count";
import { checkLimits } from "./validate";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECIMAL = /^\d{1,13}(\.\d{1,2})?$/;
const OUTCOMES: RecommendationOutcome[] = ["approve", "counter_offer", "decline"];
/** Reason-code type each recommendation needs (design 4). */
const REASON_TYPE: Record<RecommendationOutcome, string> = {
  approve: "override",
  counter_offer: "counterOffer",
  decline: "decline",
};
const APPROVAL_ACTIONS = ["approve", "decline", "return"] as const;
type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

type CaseRow = {
  id: string;
  status: string;
  amount: string;
  tenor_months: number;
  product_version_id: string;
  grade: string | null;
  min_amount: string;
  max_amount: string;
  min_tenor_months: number;
  max_tenor_months: number;
};

type PendingRow = {
  id: string;
  round: number;
  outcome: RecommendationOutcome;
  amount: string | null;
  recommended_by: string;
};

const notReviewable = () =>
  problems.conflict("not_reviewable", "Only a referred application can be reviewed.");
const notApprovable = () =>
  problems.conflict("not_approvable", "Only an application awaiting approval can be decided.");

/** A note: a string of 1–500 characters after trimming, else a field error. */
function readNote(raw: unknown, field = "note"): { note?: string; error?: ProblemFieldError } {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === ""))
    return { error: { field, code: "note_required" } };
  if (typeof raw !== "string") return { error: { field, code: "note_invalid" } };
  if (raw.trim().length > 500) return { error: { field, code: "note_too_long" } };
  return { note: raw.trim() };
}

const bodyOf = (body: unknown) =>
  body && typeof body === "object" ? (body as Record<string, unknown>) : {};

/**
 * F2 referral review (spec "referral-review"): information requests, the officer's
 * recommendation and the approver's decision within their authority limit. Every status move is
 * conditional (`updateCount`) in one transaction with its row and history event.
 */
@Injectable()
export class ReferralService {
  constructor(
    private readonly db: DataSource,
    private readonly applications: ApplicationsService,
    private readonly booking: BookingService,
  ) {}

  /** Reason codes an officer can give: override, counter-offer and decline, in catalog order. */
  async reasons(): Promise<{ code: string; type: string; staff: string }[]> {
    return this.db.query(
      `SELECT code, type, staff_wording AS staff FROM reason_codes
        WHERE type IN ('override', 'counterOffer', 'decline') ORDER BY sort_order`,
    );
  }

  /** F2 step 3: records which documents the officer asked the borrower for (checkboxes). */
  async requestInfo(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const items = this.readItems(bodyOf(body).items);
    const c = await this.load(me.tenantId, id);
    if (c.status !== "referred") throw notReviewable();
    // Checked and written under the case's row lock, so two requests for the same document, or a
    // request racing a recommendation, cannot both pass.
    await this.db.transaction(async (q) => {
      const outstanding = outstandingItems(await this.lockedInfoLines(q, c.id));
      if (items.some((i) => outstanding.includes(i)))
        throw problems.validation([{ field: "items", code: "item_already_requested" }]);
      await this.event(q, c.id, me.id, "info_requested", { items });
    });
    return this.applications.get(me.tenantId, c.id);
  }

  /**
   * F2 steps 4–5: records which requested documents arrived and, optionally, the verified monthly
   * income read from them (Joel's statements: ₱60,000).
   */
  async infoReceived(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const b = bodyOf(body);
    const items = this.readItems(b.items);
    const income = b.verifiedMonthlyIncome;
    let verified: string | undefined;
    if (income !== undefined && income !== null && income !== "") {
      if (typeof income !== "string" || !DECIMAL.test(income))
        throw problems.validation([{ field: "verifiedMonthlyIncome", code: "income_invalid" }]);
      if (new Decimal(income).lte(0))
        throw problems.validation([
          { field: "verifiedMonthlyIncome", code: "income_not_positive" },
        ]);
      verified = new Decimal(income).toFixed(2);
    }

    const c = await this.load(me.tenantId, id);
    if (c.status !== "referred") throw notReviewable();
    await this.db.transaction(async (q) => {
      const outstanding = outstandingItems(await this.lockedInfoLines(q, c.id));
      if (items.some((i) => !outstanding.includes(i)))
        throw problems.validation([{ field: "items", code: "item_not_requested" }]);
      await this.event(q, c.id, me.id, "info_received", {
        items,
        ...(verified ? { verifiedMonthlyIncome: verified } : {}),
      });
    });
    return this.applications.get(me.tenantId, c.id);
  }

  /** A non-empty list of known document codes without duplicates, else 400. */
  private readItems(raw: unknown): InfoItem[] {
    if (!Array.isArray(raw) || raw.length === 0)
      throw problems.validation([{ field: "items", code: "items_required" }]);
    const items = raw.filter((i): i is InfoItem => INFO_ITEMS.some((k) => k === i));
    if (items.length !== raw.length || new Set(items).size !== items.length)
      throw problems.validation([{ field: "items", code: "item_invalid" }]);
    return items;
  }

  /**
   * Locks the case row (FOR UPDATE), checks it is still referred, and returns its information
   * requests as they stand inside the transaction.
   */
  private async lockedInfoLines(q: EntityManager, applicationId: string) {
    const [locked] = await q.query<{ status: string }[]>(
      `SELECT status FROM applications WHERE id = $1 FOR UPDATE`,
      [applicationId],
    );
    if (locked?.status !== "referred") throw notReviewable();
    const events = await q.query<
      {
        at: Date;
        actor_id: string | null;
        actor_name: string | null;
        action: string;
        detail: Record<string, unknown>;
      }[]
    >(
      `SELECT e.at, e.actor_id, u.full_name AS actor_name, e.action, e.detail
         FROM application_events e LEFT JOIN users u ON u.id = e.actor_id
        WHERE e.application_id = $1 AND e.action IN ('info_requested', 'info_received')
        ORDER BY e.at`,
      [applicationId],
    );
    return infoRequestsFrom(events);
  }

  /** The officer's recommendation: approve, counter-offer or decline, with a matching reason. */
  async recommend(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const b = bodyOf(body);
    const errors: ProblemFieldError[] = [];
    const outcome = OUTCOMES.find((o) => o === b.outcome);
    if (!outcome) errors.push({ field: "outcome", code: "outcome_invalid" });
    const { note, error: noteError } = readNote(b.note);
    if (noteError) errors.push(noteError);
    const reasonCode = typeof b.reasonCode === "string" ? b.reasonCode : "";
    if (!reasonCode) errors.push({ field: "reasonCode", code: "reason_required" });

    const c = await this.load(me.tenantId, id);
    if (c.status !== "referred") throw notReviewable();

    if (reasonCode && outcome) {
      const [reason] = await this.db.query<{ type: string }[]>(
        `SELECT type FROM reason_codes WHERE code = $1`,
        [reasonCode],
      );
      if (!reason || reason.type !== REASON_TYPE[outcome])
        errors.push({ field: "reasonCode", code: "reason_mismatch" });
    }

    let amount: string | null = null;
    let tenorMonths: number | null = null;
    if (outcome === "approve") {
      amount = c.amount;
      tenorMonths = c.tenor_months;
    } else if (outcome === "counter_offer") {
      if (typeof b.amount !== "string" || !DECIMAL.test(b.amount))
        errors.push({ field: "amount", code: "amount_invalid" });
      else amount = new Decimal(b.amount).toFixed(2);
      if (typeof b.tenorMonths !== "number" || !Number.isInteger(b.tenorMonths))
        errors.push({ field: "tenorMonths", code: "tenor_invalid" });
      else tenorMonths = b.tenorMonths;
      errors.push(
        ...checkLimits(
          {
            ...(amount ? { amount } : {}),
            ...(tenorMonths !== null ? { tenorMonths } : {}),
          },
          {
            minAmount: c.min_amount,
            maxAmount: c.max_amount,
            minTenorMonths: c.min_tenor_months,
            maxTenorMonths: c.max_tenor_months,
          },
        ),
      );
    }
    if (errors.length) throw problems.validation(errors);

    let rate: string | null = null;
    let monthlyPayment: string | null = null;
    if (amount && tenorMonths) {
      rate = await this.rateFor(c);
      monthlyPayment = addOnMonthlyPayment(amount, rate, tenorMonths);
    }

    await this.db.transaction(async (q) => {
      await this.move(q, c.id, "referred", "recommended", notReviewable);
      // Every recommendation is a new round; earlier rounds are never overwritten (design 1).
      const [{ round }] = await q.query<{ round: number }[]>(
        `INSERT INTO recommendations (application_id, round, outcome, amount, tenor_months, rate,
           monthly_payment, reason_code, note, recommended_by)
         SELECT $1, COALESCE(MAX(round), 0) + 1, $2, $3, $4, $5, $6, $7, $8, $9
           FROM recommendations WHERE application_id = $1
         RETURNING round`,
        [c.id, outcome, amount, tenorMonths, rate, monthlyPayment, reasonCode, note, me.id],
      );
      await this.event(q, c.id, me.id, "recommended", {
        round,
        outcome,
        amount,
        tenorMonths,
        rate,
        monthlyPayment,
        reasonCode,
        note,
      });
    });
    return this.applications.get(me.tenantId, c.id);
  }

  /** The approver's decision: approve within their limit, decline, or return to the officer. */
  async decide(me: Principal, id: string, body: unknown): Promise<ApplicationDetail> {
    const b = bodyOf(body);
    const action = APPROVAL_ACTIONS.find((a) => a === b.action);
    if (!action) throw problems.validation([{ field: "action", code: "action_invalid" }]);
    let note: string | null = null;
    if (action !== "approve" || (b.note !== undefined && b.note !== null && b.note !== "")) {
      const read = readNote(b.note);
      if (read.error) throw problems.validation([read.error]);
      note = read.note ?? null;
    }

    const c = await this.load(me.tenantId, id);
    if (c.status !== "recommended") throw notApprovable();
    // The open round: the latest one without a decision.
    const [rec] = await this.db.query<PendingRow[]>(
      `SELECT id, round, outcome, amount::text AS amount, recommended_by
         FROM recommendations WHERE application_id = $1 AND decision IS NULL
        ORDER BY round DESC LIMIT 1`,
      [c.id],
    );
    if (!rec) throw notApprovable();
    if (rec.recommended_by === me.id)
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        "maker_checker",
        "Forbidden",
        "A different approver must decide this; you made the recommendation.",
      );
    // Every action needs authority over the case (mechanics 4b: cases above the limit are
    // blocked): the recommended amount, or the requested amount for a decline recommendation.
    await this.checkAuthority(me, rec.amount ?? c.amount);

    const to: Record<ApprovalAction, string> = {
      approve: rec.outcome === "decline" ? "declined" : "approved",
      decline: "declined",
      return: "referred",
    };
    const decision: Record<ApprovalAction, string> = {
      approve: "approved",
      decline: "declined",
      return: "returned",
    };
    await this.db.transaction(async (q) => {
      await this.move(q, c.id, "recommended", to[action], notApprovable);
      // A round is decided once; the decision columns are never changed afterwards.
      const decided = await updateCount(
        q,
        `UPDATE recommendations SET decision = $2, decided_by = $3, decided_at = now(),
                decision_note = $4
          WHERE id = $1 AND decision IS NULL`,
        [rec.id, decision[action], me.id, note],
      );
      if (!decided) throw notApprovable();
      await this.event(q, c.id, me.id, `approval_${decision[action]}`, {
        round: rec.round,
        outcome: rec.outcome,
        amount: rec.amount,
        ...(note ? { note } : {}),
      });
    });
    // An approved offer goes straight to the borrower to e-sign (F1/F2 step 4 is automatic).
    if (to[action] === "approved") await this.booking.sendOnApproval(me.tenantId, c.id);
    return this.applications.get(me.tenantId, c.id);
  }

  /** 403 `authority_exceeded` unless the approver's current limit covers the amount. */
  private async checkAuthority(me: Principal, amount: string): Promise<void> {
    const [limit] = await this.db.query<{ max_amount: string }[]>(
      `SELECT max_amount::text AS max_amount FROM authority_limits
        WHERE user_id = $1 AND effective_to IS NULL`,
      [me.id],
    );
    if (!limit || new Decimal(amount).gt(limit.max_amount))
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        "authority_exceeded",
        "Forbidden",
        "The amount is above your authority limit; an approver with a higher limit must decide.",
      );
  }

  /** The product rate for the decision's grade; the highest product rate when not scored. */
  private async rateFor(c: CaseRow): Promise<string> {
    const rates = await this.db.query<{ risk_grade: string; rate: string }[]>(
      `SELECT risk_grade, monthly_add_on_rate::text AS rate FROM product_rates
        WHERE product_version_id = $1`,
      [c.product_version_id],
    );
    const forGrade = rates.find((r) => r.risk_grade === c.grade);
    if (forGrade) return forGrade.rate;
    return rates.reduce((max, r) => (new Decimal(r.rate).gt(max) ? r.rate : max), "0.00");
  }

  private async load(tenantId: string, id: string): Promise<CaseRow> {
    if (!UUID.test(id)) throw problems.notFound("Application");
    const [row] = await this.db.query<CaseRow[]>(
      `SELECT a.id, a.status, a.amount::text AS amount, a.tenor_months, a.product_version_id,
              d.grade, v.min_amount::text AS min_amount, v.max_amount::text AS max_amount,
              v.min_tenor_months, v.max_tenor_months
         FROM applications a
         JOIN decisions d ON d.application_id = a.id
         JOIN product_versions v ON v.id = a.product_version_id
        WHERE a.id = $1 AND a.tenant_id = $2`,
      [id, tenantId],
    );
    if (!row) throw problems.notFound("Application");
    return row;
  }

  private async move(
    q: EntityManager,
    id: string,
    from: string,
    to: string,
    refused: () => Error,
  ): Promise<void> {
    const moved = await updateCount(
      q,
      `UPDATE applications SET status = $2 WHERE id = $1 AND status = $3`,
      [id, to, from],
    );
    if (!moved) throw refused();
  }

  private event(
    q: EntityManager,
    id: string,
    actorId: string,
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

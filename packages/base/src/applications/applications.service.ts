import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  CORE_CUSTOMER_PROFILE,
  CREDIT_BUREAU,
  KYC_AML_CHECK,
  CoreUnavailableError,
  type CoreCustomerProfile,
  type CreditBureau,
  type KycAmlCheck,
} from "@whitebank/contracts";
import { problems, type Principal, type ProblemFieldError } from "@whitebank/core";
import Decimal from "decimal.js";
import { DataSource, QueryFailedError, type EntityManager } from "typeorm";

import { isCalendarDay } from "../common/calendar-day";
import { CLOCK, type Clock } from "../common/clock";
import { likePattern, readPaging, type PageOf } from "../common/paging";
import { readDecisionTimeoutMs, withDeadline } from "../common/deadline";
import {
  buildInputs,
  decide,
  type Decision,
  type DecisionInputs,
  type DecisionSource,
  type RuleResult,
} from "../decisioning/decide";
import { loadDecisionRuleSet } from "../decisioning/decision-rule-set";
import { type Disclosure } from "./disclosure";
import { infoRequestsFrom, type InfoRequestView } from "./info-items";
import { ApplicationEvents } from "./application-events";
import { OFFER_COLUMNS, OFFER_JOIN, offeredDisclosure, type OfferRow } from "./offer-terms";
import { checkLimits, checkShape, type ApplicationRequest } from "./validate";

/** Version of the terms and conditions the consent refers to (prototype: v3.2). */
export const TERMS_VERSION = "v3.2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ApplicationStatus =
  | "approved"
  | "referred"
  | "declined"
  | "signed"
  | "booking_requested"
  | "booking_failed"
  | "booked"
  | "recommended";

export type HistoryAction =
  | "submitted"
  | "decided"
  | "signed"
  | "signature_failed"
  | "booking_requested"
  | "booking_failed"
  | "booked"
  | "sent_for_signature"
  | "info_requested"
  | "info_received"
  | "recommended"
  | "approval_approved"
  | "approval_declined"
  | "approval_returned";

export type RecommendationOutcome = "approve" | "counter_offer" | "decline";

/** The officer's recommendation on a referred case and the approver's decision on it. */
export type RecommendationView = {
  /** 1 for the first recommendation; each one after a Return is the next round. */
  round: number;
  outcome: RecommendationOutcome;
  amount: string | null;
  tenorMonths: number | null;
  rate: string | null;
  monthlyPayment: string | null;
  reason: { code: string; staff: string };
  note: string;
  recommendedBy: { id: string; name: string };
  recommendedAt: string;
  decision: "approved" | "declined" | "returned" | null;
  decidedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  decisionNote: string | null;
};

export type AgreementView = {
  disclosure: Disclosure;
  documentHash: string;
  envelopeId: string;
  certificate: string;
  signedAt: string;
  /** The officer who sent it on a retry; null when the system sent it on approval. */
  sentBy: { id: string; name: string } | null;
  /** How it was sent; null for agreements signed before the channel was recorded. */
  channel: "email" | "sms" | "in_branch" | null;
  sentTo: string | null;
  sentAt: string | null;
};

export type BookingView = {
  status: "requested" | "failed" | "booked";
  disbursementAccount: string;
  requestedBy: { id: string; name: string };
  requestedAt: string;
  checkedBy: { id: string; name: string } | null;
  coreAccountNumber: string | null;
  disbursementReference: string | null;
  failureReason: "outage" | "timeout" | null;
  bookedAt: string | null;
};

export type ApplicantView = {
  id: string;
  name: string;
  dateOfBirth: string;
  employer: string;
  email: string | null;
  mobile: string | null;
  /** The account the borrower chose for the disbursement. */
  disbursementAccount: string | null;
};

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  "approved",
  "referred",
  "declined",
  "signed",
  "booking_requested",
  "booking_failed",
  "booked",
  "recommended",
];

/** What a closing work list needs about the booking, without opening the application. */
export type BookingSummary = {
  status: BookingView["status"];
  disbursementAccount: string;
  requestedBy: string;
  checkedBy: string | null;
  coreAccountNumber: string | null;
  disbursementReference: string | null;
  failureReason: BookingView["failureReason"];
  bookedAt: string | null;
};

export type ApplicationSummary = {
  id: string;
  reference: string;
  status: ApplicationStatus;
  applicant: { id: string; name: string };
  product: { code: string; name: string };
  amount: string;
  tenorMonths: number;
  createdAt: string;
  booking: BookingSummary | null;
  /** For the Approvals list: what was recommended and by whom, while a recommendation exists. */
  recommendation: { outcome: RecommendationOutcome; amount: string | null; by: string } | null;
  /**
   * The terms an approver approved (a counter-offer or approve-as-requested round); null
   * otherwise. Pages show these once approved; `amount` and `tenorMonths` stay as requested.
   */
  approvedTerms: { amount: string; tenorMonths: number } | null;
};

export type ApplicationDetail = Omit<ApplicationSummary, "booking" | "recommendation"> & {
  applicant: ApplicantView;
  product: { code: string; name: string; version: number };
  purpose: string;
  monthlyIncome: string;
  consents: {
    creditCheck: boolean;
    dataProcessing: boolean;
    termsVersion: string;
    consentedAt: string;
  };
  createdBy: { id: string; name: string };
  /** The disclosure to sign, while the application is approved and unsigned. */
  offer: Disclosure | null;
  agreement: AgreementView | null;
  booking: BookingView | null;
  /** The latest round (the one an approver acts on, or the decided one). */
  recommendation: RecommendationView | null;
  /** Every round, oldest first; returned rounds keep their reason for return. */
  recommendations: RecommendationView[];
  /** Documents requested from the borrower and whether each has arrived (F2 steps 3–5). */
  infoRequests: InfoRequestView[];
  decision: {
    outcome: "approved" | "referred" | "declined";
    score: number | null;
    grade: string | null;
    band: Decision["band"];
    rate: string | null;
    monthlyPayment: string | null;
    reasonCodes: { code: string; type: string; staff: string }[];
    unavailable: DecisionSource[];
    ruleSet: { id: string; version: number };
    ruleResults: (RuleResult & { name: string })[];
    scoreLines: { factor: string; name: string; points: number }[];
    inputs: DecisionInputs;
    decidedAt: string;
  };
  history: {
    at: string;
    actor: { id: string; name: string } | null;
    action: HistoryAction;
    detail: Record<string, unknown>;
  }[];
};

type SummaryRow = {
  id: string;
  reference: string;
  status: ApplicationStatus;
  applicant_id: string;
  applicant_name: string;
  product_code: string;
  product_name: string;
  amount: string;
  tenor_months: number;
  created_at: Date;
  b_status?: BookingView["status"] | null;
  b_account?: string | null;
  b_requested_by?: string | null;
  b_checked_by?: string | null;
  b_core_account?: string | null;
  b_reference?: string | null;
  b_failure?: BookingView["failureReason"];
  b_booked_at?: Date | null;
  r_outcome?: RecommendationOutcome | null;
  r_amount?: string | null;
  r_by?: string | null;
  approved_amount?: string | null;
  approved_tenor_months?: number | null;
};

const toSummary = (r: SummaryRow): ApplicationSummary => ({
  id: r.id,
  reference: r.reference,
  status: r.status,
  applicant: { id: r.applicant_id, name: r.applicant_name },
  product: { code: r.product_code, name: r.product_name },
  amount: r.amount,
  tenorMonths: r.tenor_months,
  createdAt: r.created_at.toISOString(),
  booking: r.b_status
    ? {
        status: r.b_status,
        disbursementAccount: r.b_account ?? "",
        requestedBy: r.b_requested_by ?? "",
        checkedBy: r.b_checked_by ?? null,
        coreAccountNumber: r.b_core_account ?? null,
        disbursementReference: r.b_reference ?? null,
        failureReason: r.b_failure ?? null,
        bookedAt: r.b_booked_at?.toISOString() ?? null,
      }
    : null,
  recommendation: r.r_outcome
    ? { outcome: r.r_outcome, amount: r.r_amount ?? null, by: r.r_by ?? "" }
    : null,
  approvedTerms:
    r.approved_amount && r.approved_tenor_months
      ? { amount: r.approved_amount, tenorMonths: r.approved_tenor_months }
      : null,
});

/** The `status` filter: one or more known statuses, comma-separated; null when not sent. */
function readStatuses(status: unknown, errors: ProblemFieldError[]): string[] | null {
  if (status === undefined || status === "") return null;
  const statuses = typeof status === "string" ? status.split(",").map((s) => s.trim()) : [];
  if (!statuses.length || statuses.some((s) => !APPLICATION_STATUSES.some((k) => k === s))) {
    errors.push({ field: "status", code: "status_invalid" });
    return null;
  }
  return statuses;
}

const SUMMARY_SELECT = `
  SELECT a.id, a.reference, a.status, ap.id AS applicant_id, ap.full_name AS applicant_name,
         p.code AS product_code, p.name AS product_name, a.amount::text AS amount, a.tenor_months,
         a.created_at, b.status AS b_status, b.disbursement_account AS b_account,
         bm.full_name AS b_requested_by, bc.full_name AS b_checked_by,
         b.core_account_number AS b_core_account, b.disbursement_reference AS b_reference,
         b.failure_reason AS b_failure, b.booked_at AS b_booked_at,
         r.outcome AS r_outcome, r.amount::text AS r_amount, ru.full_name AS r_by,
         ro.amount::text AS approved_amount, ro.tenor_months AS approved_tenor_months
    FROM applications a
    JOIN applicants ap ON ap.id = a.applicant_id
    JOIN product_versions v ON v.id = a.product_version_id
    JOIN products p ON p.id = v.product_id
    LEFT JOIN bookings b ON b.application_id = a.id
    LEFT JOIN users bm ON bm.id = b.requested_by
    LEFT JOIN users bc ON bc.id = b.checked_by
    LEFT JOIN LATERAL (
      SELECT outcome, amount, recommended_by FROM recommendations
       WHERE application_id = a.id ORDER BY round DESC LIMIT 1) r ON true
    LEFT JOIN users ru ON ru.id = r.recommended_by
    ${OFFER_JOIN}`;

type RoundRow = {
  round: number;
  outcome: RecommendationOutcome;
  amount: string | null;
  tenor_months: number | null;
  rate: string | null;
  monthly_payment: string | null;
  reason_code: string;
  reason_staff: string;
  note: string;
  recommended_by: string;
  recommended_by_name: string;
  recommended_at: Date;
  decision: RecommendationView["decision"];
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: Date | null;
  decision_note: string | null;
};

const toRecommendationView = (r: RoundRow): RecommendationView => ({
  round: r.round,
  outcome: r.outcome,
  amount: r.amount,
  tenorMonths: r.tenor_months,
  rate: r.rate,
  monthlyPayment: r.monthly_payment,
  reason: { code: r.reason_code, staff: r.reason_staff },
  note: r.note,
  recommendedBy: { id: r.recommended_by, name: r.recommended_by_name },
  recommendedAt: r.recommended_at.toISOString(),
  decision: r.decision,
  decidedBy: r.decided_by ? { id: r.decided_by, name: r.decided_by_name ?? "" } : null,
  decidedAt: r.decided_at?.toISOString() ?? null,
  decisionNote: r.decision_note,
});

@Injectable()
export class ApplicationsService {
  private readonly log = new Logger(ApplicationsService.name);
  private readonly timeoutMs = readDecisionTimeoutMs();

  constructor(
    private readonly db: DataSource,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(CREDIT_BUREAU) private readonly bureau: CreditBureau,
    @Inject(KYC_AML_CHECK) private readonly kycAml: KycAmlCheck,
    @Inject(CORE_CUSTOMER_PROFILE) private readonly core: CoreCustomerProfile,
    private readonly events: ApplicationEvents,
  ) {}

  /** The bank's seeded applicants, by name. */
  async applicants(tenantId: string): Promise<ApplicantView[]> {
    const rows = await this.db.query<
      {
        id: string;
        full_name: string;
        date_of_birth: string;
        employer: string;
        email: string | null;
        mobile: string | null;
        disbursement_account: string | null;
      }[]
    >(
      `SELECT id, full_name, to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth, employer,
              email, mobile, disbursement_account
         FROM applicants WHERE tenant_id = $1 ORDER BY full_name`,
      [tenantId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      dateOfBirth: r.date_of_birth,
      employer: r.employer,
      email: r.email,
      mobile: r.mobile,
      disbursementAccount: r.disbursement_account,
    }));
  }

  /**
   * The bank's applications, newest first; `status` is an optional comma-separated filter
   * (closing work lists). An unknown status is a 400 with `status_invalid`.
   */
  async list(tenantId: string, status?: unknown): Promise<ApplicationSummary[]> {
    const errors: ProblemFieldError[] = [];
    const statuses = readStatuses(status, errors);
    if (errors.length) throw problems.validation(errors);
    const rows = await this.db.query<SummaryRow[]>(
      `${SUMMARY_SELECT} WHERE a.tenant_id = $1 AND ($2::text[] IS NULL OR a.status = ANY($2))
        ORDER BY a.created_at DESC, a.reference DESC`,
      [tenantId, statuses],
    );
    return rows.map(toSummary);
  }

  /**
   * One page of the bank's applications, newest first, with the total (spec "Paged application
   * list", "Application list filters"): by status, text in the reference or applicant, product,
   * submission days (Manila) and the caller's authority limit.
   */
  async listPage(
    me: Principal,
    query: Record<string, unknown>,
  ): Promise<PageOf<ApplicationSummary>> {
    const errors: ProblemFieldError[] = [];
    const text = (key: string) => {
      const v = query[key];
      return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
    };
    const statuses = readStatuses(query.status, errors);
    const search = text("q");
    if (search && search.length > 100) errors.push({ field: "q", code: "search_too_long" });
    const product = text("product");
    if (product && !/^[A-Za-z0-9_-]{1,32}$/.test(product))
      errors.push({ field: "product", code: "product_invalid" });
    const from = text("from");
    const to = text("to");
    if (from && !isCalendarDay(from)) errors.push({ field: "from", code: "date_invalid" });
    if (to && !isCalendarDay(to)) errors.push({ field: "to", code: "date_invalid" });
    const limit = text("limit");
    if (limit && limit !== "within" && limit !== "above")
      errors.push({ field: "limit", code: "limit_invalid" });
    const { page, pageSize } = readPaging(query, 10, errors);
    if (errors.length) throw problems.validation(errors);

    // The decided amount (the latest recommendation's, else the request) against the caller's
    // current authority limit; callers without a limit are not filtered by it.
    const filter = `
      LEFT JOIN authority_limits lim ON lim.user_id = $2 AND lim.effective_to IS NULL
      WHERE a.tenant_id = $1
        AND ($3::text[] IS NULL OR a.status = ANY($3))
        AND ($4::text IS NULL OR a.reference ILIKE $4 OR ap.full_name ILIKE $4)
        AND ($5::text IS NULL OR p.code = $5)
        AND ($6::date IS NULL OR (a.created_at AT TIME ZONE 'Asia/Manila')::date >= $6::date)
        AND ($7::date IS NULL OR (a.created_at AT TIME ZONE 'Asia/Manila')::date <= $7::date)
        AND ($8::text IS NULL OR lim.max_amount IS NULL
             OR (COALESCE(r.amount, a.amount) > lim.max_amount) = ($8 = 'above'))`;
    const params = [
      me.tenantId,
      me.id,
      statuses,
      search ? likePattern(search) : null,
      product,
      from,
      to,
      limit,
    ];
    const [rows, [{ total }]] = await Promise.all([
      this.db.query<SummaryRow[]>(
        `${SUMMARY_SELECT} ${filter}
          ORDER BY a.created_at DESC, a.reference DESC LIMIT $9 OFFSET $10`,
        [...params, pageSize, (page - 1) * pageSize],
      ),
      this.db.query<{ total: number }[]>(
        `SELECT count(*)::int AS total FROM (${SUMMARY_SELECT} ${filter}) x`,
        params,
      ),
    ]);
    return { items: rows.map(toSummary), total, page, pageSize };
  }

  /**
   * Validates, decides and stores an application (spec "Application capture", "Automated
   * decision"). Nothing is written until the decision is made; then one transaction stores the
   * application, its decision and its history. A repeated submit key returns the first result.
   */
  async create(
    me: Principal,
    body: unknown,
  ): Promise<{ created: boolean; application: ApplicationDetail }> {
    const { errors, request } = checkShape(body);

    if (request.submitKey) {
      const existing = await this.bySubmitKey(me, request.submitKey);
      if (existing)
        return { created: false, application: this.sameRequestOr409(existing, request) };
    }

    const [version] = request.productCode
      ? await this.db.query<
          {
            id: string;
            min_amount: string;
            max_amount: string;
            min_tenor_months: number;
            max_tenor_months: number;
          }[]
        >(
          `SELECT v.id, v.min_amount::text AS min_amount, v.max_amount::text AS max_amount,
                  v.min_tenor_months, v.max_tenor_months
             FROM products p JOIN product_versions v ON v.product_id = p.id AND v.status = 'published'
            WHERE p.tenant_id = $1 AND p.code = $2`,
          [me.tenantId, request.productCode],
        )
      : [];
    if (request.productCode && !version)
      errors.push({ field: "productCode", code: "product_unknown" });

    const [applicant] = request.applicantId
      ? await this.db.query<{ date_of_birth: string }[]>(
          `SELECT to_char(date_of_birth, 'YYYY-MM-DD') AS date_of_birth FROM applicants
            WHERE id = $1 AND tenant_id = $2`,
          [request.applicantId, me.tenantId],
        )
      : [];
    if (request.applicantId && !applicant)
      errors.push({ field: "applicantId", code: "applicant_unknown" });

    if (version)
      errors.push(
        ...checkLimits(request, {
          minAmount: version.min_amount,
          maxAmount: version.max_amount,
          minTenorMonths: version.min_tenor_months,
          maxTenorMonths: version.max_tenor_months,
        }),
      );
    if (errors.length || !version || !applicant) throw problems.validation(errors);
    const req = request as ApplicationRequest;

    const ruleSet = await loadDecisionRuleSet(this.db.manager, {
      tenantId: me.tenantId,
      productVersionId: version.id,
    });
    if (!ruleSet) throw problems.conflict("no_rule_set", "The bank has no published rule set.");

    const sources = await this.gather(req.applicantId);
    const inputs = buildInputs({
      applicationDate: this.clock.today(),
      dateOfBirth: applicant.date_of_birth,
      application: {
        amount: req.amount,
        tenorMonths: req.tenorMonths,
        monthlyIncome: req.monthlyIncome,
      },
      ...sources,
      rates: ruleSet.rates,
      autoApproveMaxAmount: ruleSet.autoApproveMaxAmount,
    });
    const decision = decide(inputs, ruleSet);

    let id: string;
    try {
      id = await this.db.transaction((q) =>
        this.store(q, me, req, version.id, ruleSet.id, ruleSet.version, inputs, decision),
      );
    } catch (error) {
      // A concurrent first submit with the same key won the race: return its application.
      if (isSubmitKeyClash(error)) {
        const existing = await this.bySubmitKey(me, req.submitKey);
        if (existing) return { created: false, application: this.sameRequestOr409(existing, req) };
      }
      throw error;
    }
    return { created: true, application: await this.detail(me.tenantId, id) };
  }

  /**
   * How many cases wait for this user's next step, keyed by sidebar item (spec "Next-step
   * counts"). Each count follows a permission the user holds: send approved offers they
   * created for e-signature (`application.create`), request booking of signed cases
   * (`booking.create`), check bookings someone else requested and retry failed ones
   * (`booking.check`). Counts for permissions they lack are 0.
   */
  async nextSteps(me: Principal): Promise<{
    applications: number;
    booking: number;
    bookingExceptions: number;
    workQueues: number;
    approvals: number;
  }> {
    const has = (p: string) => me.permissions.includes(p);
    const [row] = await this.db.query<
      {
        approved: number;
        signed: number;
        requested: number;
        failed: number;
        referred: number;
        to_approve: number;
      }[]
    >(
      `SELECT count(*) FILTER (WHERE a.status = 'approved' AND a.created_by = $2)::int AS approved,
              count(*) FILTER (WHERE a.status = 'signed')::int AS signed,
              count(*) FILTER (WHERE a.status = 'booking_requested'
                                 AND b.requested_by <> $2)::int AS requested,
              count(*) FILTER (WHERE a.status = 'booking_failed')::int AS failed,
              count(*) FILTER (WHERE a.status = 'referred')::int AS referred,
              count(*) FILTER (WHERE a.status = 'recommended' AND r.recommended_by <> $2
                                 AND COALESCE(r.amount, a.amount) <= lim.max_amount)::int
                AS to_approve
         FROM applications a
         LEFT JOIN bookings b ON b.application_id = a.id
         LEFT JOIN LATERAL (
           SELECT outcome, amount, recommended_by FROM recommendations
            WHERE application_id = a.id ORDER BY round DESC LIMIT 1) r ON true
         LEFT JOIN authority_limits lim ON lim.user_id = $2 AND lim.effective_to IS NULL
        WHERE a.tenant_id = $1`,
      [me.tenantId, me.id],
    );
    return {
      applications: has("application.create") ? row.approved : 0,
      booking:
        (has("booking.create") ? row.signed : 0) + (has("booking.check") ? row.requested : 0),
      bookingExceptions: has("booking.check") ? row.failed : 0,
      // A referred case waits for a recommendation (design 5a), not just for someone to open it.
      workQueues: has("terms.recommend") ? row.referred : 0,
      approvals: has("application.approve") ? row.to_approve : 0,
    };
  }

  /** One application with its decision and history, or 404. */
  async get(tenantId: string, id: string): Promise<ApplicationDetail> {
    if (!UUID.test(id)) throw problems.notFound("Application");
    return this.detail(tenantId, id);
  }

  /** Calls the three sources in parallel; a failure or a missed deadline marks it unavailable. */
  private async gather(applicantId: string) {
    const call = async <T>(source: DecisionSource, work: () => Promise<T>) => {
      try {
        return { ok: true as const, value: await withDeadline(work(), this.timeoutMs) };
      } catch (error) {
        const reason = error instanceof CoreUnavailableError ? error.reason : "unexpected error";
        this.log.warn(`Decision source ${source} unavailable (${reason}).`);
        return { ok: false as const };
      }
    };
    const [bureau, kycAml, customer] = await Promise.all([
      call("bureau", () => this.bureau.getReport(applicantId)),
      call("kycAml", () => this.kycAml.screen(applicantId)),
      call("coreCustomer", () => this.core.getProfile(applicantId)),
    ]);
    const unavailable: DecisionSource[] = [];
    if (!bureau.ok) unavailable.push("bureau");
    if (!kycAml.ok) unavailable.push("kycAml");
    if (!customer.ok) unavailable.push("coreCustomer");
    return {
      bureau: bureau.ok ? bureau.value : null,
      kycAml: kycAml.ok ? kycAml.value : null,
      customer: customer.ok ? customer.value : null,
      unavailable,
    };
  }

  private async store(
    q: EntityManager,
    me: Principal,
    req: ApplicationRequest,
    productVersionId: string,
    ruleSetId: string,
    ruleSetVersion: number,
    inputs: DecisionInputs,
    d: Decision,
  ): Promise<string> {
    const [{ id }] = await q.query<{ id: string }[]>(
      `INSERT INTO applications (tenant_id, applicant_id, product_version_id, amount, tenor_months,
         purpose, monthly_income, consent_credit_check, consent_data_processing,
         consent_terms_version, consented_at, status, created_by, submit_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, true, $8, now(), $9, $10, $11) RETURNING id`,
      [
        me.tenantId,
        req.applicantId,
        productVersionId,
        req.amount,
        req.tenorMonths,
        req.purpose,
        req.monthlyIncome,
        TERMS_VERSION,
        d.outcome,
        me.id,
        req.submitKey,
      ],
    );
    await q.query(
      `INSERT INTO decisions (application_id, rule_set_id, rule_set_version, outcome, score, grade,
         band, rate, monthly_payment, reason_codes, unavailable, inputs, rule_results, score_lines)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        id,
        ruleSetId,
        ruleSetVersion,
        d.outcome,
        d.score,
        d.grade,
        d.band,
        d.rate,
        d.monthlyPayment,
        d.reasonCodes,
        d.unavailable,
        JSON.stringify(inputs),
        JSON.stringify(d.ruleResults),
        JSON.stringify(d.scoreLines),
      ],
    );
    await this.events.write(q, id, me.id, "submitted");
    await this.events.write(q, id, null, "decided", {
      outcome: d.outcome,
      reasonCodes: d.reasonCodes,
    });
    return id;
  }

  private async bySubmitKey(me: Principal, submitKey: string): Promise<ApplicationDetail | null> {
    const [row] = await this.db.query<{ id: string }[]>(
      `SELECT id FROM applications WHERE created_by = $1 AND submit_key = $2`,
      [me.id, submitKey],
    );
    return row ? this.detail(me.tenantId, row.id) : null;
  }

  /** The first application for this key, if the request is the same one; else 409. */
  private sameRequestOr409(
    existing: ApplicationDetail,
    req: Partial<ApplicationRequest>,
  ): ApplicationDetail {
    const same =
      existing.applicant.id === req.applicantId &&
      existing.product.code === req.productCode &&
      req.amount !== undefined &&
      new Decimal(existing.amount).eq(req.amount) &&
      existing.tenorMonths === req.tenorMonths;
    if (!same)
      throw problems.conflict(
        "submit_key_reused",
        "This submit key was already used for a different application.",
      );
    return existing;
  }

  private async detail(tenantId: string, id: string): Promise<ApplicationDetail> {
    const [row] = await this.db.query<
      (SummaryRow & {
        applicant_dob: string;
        applicant_employer: string;
        applicant_email: string | null;
        applicant_mobile: string | null;
        applicant_disbursement_account: string | null;
        product_version: number;
        purpose: string;
        monthly_income: string;
        consent_credit_check: boolean;
        consent_data_processing: boolean;
        consent_terms_version: string;
        consented_at: Date;
        created_by: string;
        created_by_name: string;
      } & OfferRow)[]
    >(
      `SELECT a.id, a.reference, a.status, ap.id AS applicant_id, ap.full_name AS applicant_name,
              to_char(ap.date_of_birth, 'YYYY-MM-DD') AS applicant_dob, ap.employer AS applicant_employer,
              ap.email AS applicant_email, ap.mobile AS applicant_mobile,
              ap.disbursement_account AS applicant_disbursement_account,
              p.code AS product_code, p.name AS product_name, v.version AS product_version,
              a.amount::text AS amount, a.tenor_months, a.purpose, a.monthly_income::text AS monthly_income,
              a.consent_credit_check, a.consent_data_processing, a.consent_terms_version, a.consented_at,
              a.created_by, u.full_name AS created_by_name, a.created_at, ${OFFER_COLUMNS},
              ro.amount::text AS approved_amount, ro.tenor_months AS approved_tenor_months
         FROM applications a
         JOIN applicants ap ON ap.id = a.applicant_id
         JOIN product_versions v ON v.id = a.product_version_id
         JOIN products p ON p.id = v.product_id
         JOIN users u ON u.id = a.created_by
         JOIN decisions d ON d.application_id = a.id
         ${OFFER_JOIN}
        WHERE a.id = $1 AND a.tenant_id = $2`,
      [id, tenantId],
    );
    if (!row) throw problems.notFound("Application");

    const [[d], events, [agreement], [booking], rounds] = await Promise.all([
      this.db.query<
        {
          outcome: ApplicationDetail["decision"]["outcome"];
          score: number | null;
          grade: string | null;
          band: Decision["band"];
          rate: string | null;
          monthly_payment: string | null;
          reason_codes: string[];
          unavailable: DecisionSource[];
          rule_set_id: string;
          rule_set_version: number;
          inputs: DecisionInputs;
          rule_results: RuleResult[];
          score_lines: { factor: string; points: number }[];
          decided_at: Date;
        }[]
      >(
        `SELECT outcome, score, grade, band, rate::text AS rate, monthly_payment::text AS monthly_payment,
                reason_codes, unavailable, rule_set_id, rule_set_version, inputs, rule_results,
                score_lines, decided_at
           FROM decisions WHERE application_id = $1`,
        [id],
      ),
      this.db.query<
        {
          at: Date;
          actor_id: string | null;
          actor_name: string | null;
          action: HistoryAction;
          detail: Record<string, unknown>;
        }[]
      >(
        `SELECT e.at, e.actor_id, u.full_name AS actor_name, e.action, e.detail
           FROM application_events e LEFT JOIN users u ON u.id = e.actor_id
          WHERE e.application_id = $1 ORDER BY e.at, e.action DESC`,
        [id],
      ),
      this.db.query<
        {
          disclosure: Disclosure;
          document_hash: string;
          envelope_id: string;
          certificate: string;
          signed_at: Date;
          sent_by: string | null;
          sent_by_name: string | null;
          channel: AgreementView["channel"];
          sent_to: string | null;
          sent_at: Date | null;
        }[]
      >(
        `SELECT g.disclosure, g.document_hash, g.envelope_id, g.certificate, g.signed_at, g.sent_by,
                u.full_name AS sent_by_name, g.channel, g.sent_to, g.sent_at
           FROM loan_agreements g LEFT JOIN users u ON u.id = g.sent_by
          WHERE g.application_id = $1`,
        [id],
      ),
      this.db.query<
        {
          status: BookingView["status"];
          disbursement_account: string;
          requested_by: string;
          requested_by_name: string;
          requested_at: Date;
          checked_by: string | null;
          checked_by_name: string | null;
          core_account_number: string | null;
          disbursement_reference: string | null;
          failure_reason: BookingView["failureReason"];
          booked_at: Date | null;
        }[]
      >(
        `SELECT b.status, b.disbursement_account, b.requested_by, m.full_name AS requested_by_name,
                b.requested_at, b.checked_by, c.full_name AS checked_by_name,
                b.core_account_number, b.disbursement_reference, b.failure_reason, b.booked_at
           FROM bookings b
           JOIN users m ON m.id = b.requested_by
           LEFT JOIN users c ON c.id = b.checked_by
          WHERE b.application_id = $1`,
        [id],
      ),
      this.db.query<
        {
          round: number;
          outcome: RecommendationOutcome;
          amount: string | null;
          tenor_months: number | null;
          rate: string | null;
          monthly_payment: string | null;
          reason_code: string;
          reason_staff: string;
          note: string;
          recommended_by: string;
          recommended_by_name: string;
          recommended_at: Date;
          decision: RecommendationView["decision"];
          decided_by: string | null;
          decided_by_name: string | null;
          decided_at: Date | null;
          decision_note: string | null;
        }[]
      >(
        `SELECT r.round, r.outcome, r.amount::text AS amount, r.tenor_months, r.rate::text AS rate,
                r.monthly_payment::text AS monthly_payment, r.reason_code,
                rc.staff_wording AS reason_staff, r.note, r.recommended_by,
                ru.full_name AS recommended_by_name, r.recommended_at, r.decision, r.decided_by,
                du.full_name AS decided_by_name, r.decided_at, r.decision_note
           FROM recommendations r
           JOIN reason_codes rc ON rc.code = r.reason_code
           JOIN users ru ON ru.id = r.recommended_by
           LEFT JOIN users du ON du.id = r.decided_by
          WHERE r.application_id = $1
          ORDER BY r.round`,
        [id],
      ),
    ]);
    if (!d) throw new Error(`Application ${id} has no decision.`);

    const [ruleNames, factorNames, reasons] = await Promise.all([
      this.db.query<{ reason_code: string; name: string }[]>(
        `SELECT reason_code, name FROM policy_rules WHERE rule_set_id = $1`,
        [d.rule_set_id],
      ),
      this.db.query<{ factor: string; name: string }[]>(
        `SELECT DISTINCT factor, factor_name AS name FROM scorecard_factors WHERE rule_set_id = $1`,
        [d.rule_set_id],
      ),
      this.db.query<{ code: string; type: string; staff_wording: string }[]>(
        `SELECT code, type, staff_wording FROM reason_codes WHERE code = ANY($1)`,
        [d.reason_codes],
      ),
    ]);
    const ruleName = new Map(ruleNames.map((r) => [r.reason_code, r.name]));
    const factorName = new Map(factorNames.map((f) => [f.factor, f.name]));
    const reason = new Map(reasons.map((r) => [r.code, r]));

    return {
      ...toSummary(row),
      applicant: {
        id: row.applicant_id,
        name: row.applicant_name,
        dateOfBirth: row.applicant_dob,
        employer: row.applicant_employer,
        email: row.applicant_email,
        mobile: row.applicant_mobile,
        disbursementAccount: row.applicant_disbursement_account,
      },
      product: { code: row.product_code, name: row.product_name, version: row.product_version },
      purpose: row.purpose,
      monthlyIncome: row.monthly_income,
      consents: {
        creditCheck: row.consent_credit_check,
        dataProcessing: row.consent_data_processing,
        termsVersion: row.consent_terms_version,
        consentedAt: row.consented_at.toISOString(),
      },
      createdBy: { id: row.created_by, name: row.created_by_name },
      // The offered terms: an approved recommendation's, else the decision's (spec "Offer disclosure").
      offer: row.status === "approved" ? offeredDisclosure(row, row.consent_terms_version) : null,
      recommendations: rounds.map(toRecommendationView),
      infoRequests: infoRequestsFrom(events),
      recommendation: rounds.length ? toRecommendationView(rounds[rounds.length - 1]) : null,
      agreement: agreement
        ? {
            disclosure: agreement.disclosure,
            documentHash: agreement.document_hash,
            envelopeId: agreement.envelope_id,
            certificate: agreement.certificate,
            signedAt: agreement.signed_at.toISOString(),
            sentBy: agreement.sent_by
              ? { id: agreement.sent_by, name: agreement.sent_by_name ?? "" }
              : null,
            channel: agreement.channel,
            sentTo: agreement.sent_to,
            sentAt: agreement.sent_at?.toISOString() ?? null,
          }
        : null,
      booking: booking
        ? {
            status: booking.status,
            disbursementAccount: booking.disbursement_account,
            requestedBy: { id: booking.requested_by, name: booking.requested_by_name },
            requestedAt: booking.requested_at.toISOString(),
            checkedBy: booking.checked_by
              ? { id: booking.checked_by, name: booking.checked_by_name ?? "" }
              : null,
            coreAccountNumber: booking.core_account_number,
            disbursementReference: booking.disbursement_reference,
            failureReason: booking.failure_reason,
            bookedAt: booking.booked_at?.toISOString() ?? null,
          }
        : null,
      decision: {
        outcome: d.outcome,
        score: d.score,
        grade: d.grade,
        band: d.band,
        rate: d.rate,
        monthlyPayment: d.monthly_payment,
        reasonCodes: d.reason_codes.map((code) => ({
          code,
          type: reason.get(code)?.type ?? "refer",
          staff: reason.get(code)?.staff_wording ?? code,
        })),
        unavailable: d.unavailable,
        ruleSet: { id: d.rule_set_id, version: d.rule_set_version },
        ruleResults: d.rule_results.map((r) => ({ ...r, name: ruleName.get(r.code) ?? r.code })),
        scoreLines: d.score_lines.map((l) => ({
          ...l,
          name: factorName.get(l.factor) ?? l.factor,
        })),
        inputs: d.inputs,
        decidedAt: d.decided_at.toISOString(),
      },
      history: events.map((e) => ({
        at: e.at.toISOString(),
        actor: e.actor_id ? { id: e.actor_id, name: e.actor_name ?? "" } : null,
        action: e.action,
        detail: e.detail,
      })),
    };
  }
}

function isSubmitKeyClash(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string } | undefined;
  return driver?.code === "23505" && driver.constraint === "applications_submit_key_unique";
}

import { Inject, Injectable } from "@nestjs/common";
import { problems, type Principal, type ProblemFieldError } from "@whitebank/core";
import Decimal from "decimal.js";
import { DataSource } from "typeorm";

import { daysBefore, isCalendarDay } from "../common/calendar-day";
import { CLOCK, type Clock } from "../common/clock";
import { OFFER_JOIN } from "../applications/offer-terms";

/** Statuses that passed approval (auto-approved, or approved by an approver). */
const APPROVED = ["approved", "signed", "booking_requested", "booking_failed", "booked"];
const IN_REVIEW = ["referred", "recommended"];

/** The step an open application waits on, by its status (spec "Where cases stall"). */
export const STALL_STAGES = {
  awaiting_review: "referred",
  awaiting_approval: "recommended",
  not_signed: "approved",
  not_booked: "signed",
  booking_requested: "booking_requested",
  booking_failed: "booking_failed",
} as const;
export type StallStage = keyof typeof STALL_STAGES;
const isStallStage = (v: string): v is StallStage => Object.hasOwn(STALL_STAGES, v);

export type StalledCase = {
  id: string;
  reference: string;
  applicant: string;
  /** The approved terms' amount when approved, else the request; a decimal string. */
  amount: string;
  /** When the case reached its current step (its latest history event). */
  since: string;
  daysWaiting: number;
};

export type FunnelProductRow = {
  code: string;
  name: string;
  submitted: number;
  approved: number;
  approvalRate: number | null;
  booked: number;
  bookedValue: string;
};

export type OriginationFunnel = {
  from: string;
  to: string;
  submitted: number;
  approved: number;
  booked: number;
  declined: number;
  inReview: number;
  /** Approved as a share of submitted, percent with one decimal; null when nothing submitted. */
  approvalRate: number | null;
  /** Booked as a share of approved, percent with one decimal; null when nothing approved. */
  bookingRate: number | null;
  /** The amounts lent (signed terms of booked loans), a decimal string. */
  bookedValue: string;
  /** Approved split by path; straightThroughRate = auto as a share of approved (one decimal). */
  paths: { auto: number; afterReview: number; straightThroughRate: number | null };
  /** Decimal strings: requested by all submitted, approved terms, lent, and counter-offer cuts. */
  value: { requested: string; approved: string; booked: string; counterOfferReduction: string };
  stalls: { stage: StallStage; count: number }[];
  /**
   * Every day of the period (bank's calendar): applications submitted that day, and of those how
   * many are booked now.
   */
  daily: { day: string; submitted: number; booked: number }[];
  /** How the period's applications fared when a service was down (spec "Outage resilience"). */
  outages: Outages;
  products: FunnelProductRow[];
};

/** Decision sources that can be unavailable (the decision refers instead of declining). */
const SOURCES = ["bureau", "kycAml", "coreCustomer"] as const;

export type Outages = {
  /** Decided while at least one source was unavailable; referred to a person; declined anyway. */
  decided: number;
  referred: number;
  declined: number;
  bySource: { source: (typeof SOURCES)[number]; cases: number }[];
  /** Failed attempts, the cases they hit, and how many of those cases went through on retry. */
  booking: { failures: number; cases: number; recovered: number };
  signature: { failures: number; cases: number; recovered: number };
};

type Row = {
  code: string;
  name: string;
  submitted: number;
  approved: number;
  booked: number;
  declined: number;
  in_review: number;
  booked_value: string;
  auto: number;
  after_review: number;
  requested: string;
  approved_value: string;
  approved_requested: string;
} & Record<StallStage, number>;

const rate = (part: number, whole: number) =>
  whole === 0 ? null : new Decimal(part).div(whole).times(100).toDecimalPlaces(1).toNumber();

/**
 * Origination funnel (PRD LND-RPT-001, spec "origination-funnel"): applications submitted in the
 * period, by where they are now, overall and by product. Read-only.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly db: DataSource,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async originationFunnel(
    me: Principal,
    query: Record<string, unknown>,
  ): Promise<OriginationFunnel> {
    const { from, to } = this.period(query);

    const rows = await this.db.query<Row[]>(
      `SELECT p.code, p.name,
              count(*)::int AS submitted,
              count(*) FILTER (WHERE a.status = ANY($4))::int AS approved,
              count(*) FILTER (WHERE a.status = 'booked')::int AS booked,
              count(*) FILTER (WHERE a.status = 'declined')::int AS declined,
              count(*) FILTER (WHERE a.status = ANY($5))::int AS in_review,
              COALESCE(sum((g.disclosure->>'amount')::numeric) FILTER (WHERE a.status = 'booked'), 0)::text
                AS booked_value,
              count(*) FILTER (WHERE a.status = ANY($4) AND d.outcome = 'approved')::int AS auto,
              count(*) FILTER (WHERE a.status = ANY($4) AND d.outcome = 'referred')::int AS after_review,
              sum(a.amount)::text AS requested,
              COALESCE(sum(COALESCE(ro.amount, a.amount)) FILTER (WHERE a.status = ANY($4)), 0)::text
                AS approved_value,
              COALESCE(sum(a.amount) FILTER (WHERE a.status = ANY($4)), 0)::text AS approved_requested,
              ${Object.entries(STALL_STAGES)
                // Statuses are parameters ($6…); only the constant stage keys name the columns.
                .map(([k], i) => `count(*) FILTER (WHERE a.status = $${6 + i})::int AS ${k}`)
                .join(",\n              ")}
         FROM applications a
         JOIN product_versions v ON v.id = a.product_version_id
         JOIN products p ON p.id = v.product_id
         LEFT JOIN decisions d ON d.application_id = a.id
         LEFT JOIN loan_agreements g ON g.application_id = a.id
         ${OFFER_JOIN}
        WHERE a.tenant_id = $1
          AND (a.created_at AT TIME ZONE 'Asia/Manila')::date BETWEEN $2::date AND $3::date
        GROUP BY p.code, p.name
        ORDER BY p.name`,
      [me.tenantId, from, to, APPROVED, IN_REVIEW, ...Object.values(STALL_STAGES)],
    );

    const daily = await this.db.query<{ day: string; submitted: number; booked: number }[]>(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
              count(a.id)::int AS submitted,
              count(a.id) FILTER (WHERE a.status = 'booked')::int AS booked
         FROM generate_series($2::date, $3::date, interval '1 day') AS d(day)
         LEFT JOIN applications a
           ON a.tenant_id = $1 AND (a.created_at AT TIME ZONE 'Asia/Manila')::date = d.day::date
        GROUP BY d.day
        ORDER BY d.day`,
      [me.tenantId, from, to],
    );

    const [o] = await this.db.query<Record<string, number>[]>(
      `SELECT count(*) FILTER (WHERE cardinality(d.unavailable) > 0)::int AS decided,
              count(*) FILTER (WHERE cardinality(d.unavailable) > 0 AND d.outcome = 'referred')::int
                AS referred,
              count(*) FILTER (WHERE cardinality(d.unavailable) > 0 AND d.outcome = 'declined')::int
                AS declined,
              ${SOURCES.map(
                (s, i) => `count(*) FILTER (WHERE $${4 + i} = ANY(d.unavailable))::int AS "${s}"`,
              ).join(",\n              ")},
              (SELECT count(*) FROM application_events e WHERE e.application_id = ANY(array_agg(a.id))
                  AND e.action = 'booking_failed')::int AS booking_failures,
              (SELECT count(DISTINCT e.application_id) FROM application_events e
                WHERE e.application_id = ANY(array_agg(a.id)) AND e.action = 'booking_failed')::int
                AS booking_cases,
              count(*) FILTER (WHERE a.status = 'booked' AND EXISTS (
                SELECT 1 FROM application_events e WHERE e.application_id = a.id
                   AND e.action = 'booking_failed'))::int AS booking_recovered,
              (SELECT count(*) FROM application_events e WHERE e.application_id = ANY(array_agg(a.id))
                  AND e.action = 'signature_failed')::int AS signature_failures,
              (SELECT count(DISTINCT e.application_id) FROM application_events e
                WHERE e.application_id = ANY(array_agg(a.id)) AND e.action = 'signature_failed')::int
                AS signature_cases,
              count(*) FILTER (WHERE a.status = ANY($7) AND EXISTS (
                SELECT 1 FROM application_events e WHERE e.application_id = a.id
                   AND e.action = 'signature_failed'))::int AS signature_recovered
         FROM applications a
         LEFT JOIN decisions d ON d.application_id = a.id
        WHERE a.tenant_id = $1
          AND (a.created_at AT TIME ZONE 'Asia/Manila')::date BETWEEN $2::date AND $3::date`,
      [
        me.tenantId,
        from,
        to,
        ...SOURCES,
        ["signed", "booking_requested", "booking_failed", "booked"],
      ],
    );
    const outages: Outages = {
      decided: o.decided,
      referred: o.referred,
      declined: o.declined,
      bySource: SOURCES.map((source) => ({ source, cases: o[source] })),
      booking: {
        failures: o.booking_failures,
        cases: o.booking_cases,
        recovered: o.booking_recovered,
      },
      signature: {
        failures: o.signature_failures,
        cases: o.signature_cases,
        recovered: o.signature_recovered,
      },
    };

    const sum = (
      k: "submitted" | "approved" | "booked" | "declined" | "in_review" | "auto" | "after_review",
    ) => rows.reduce((t, r) => t + r[k], 0);
    const money = (k: "booked_value" | "requested" | "approved_value" | "approved_requested") =>
      rows.reduce((t, r) => t.plus(r[k] ?? 0), new Decimal(0));
    const submitted = sum("submitted");
    const approved = sum("approved");
    const booked = sum("booked");
    const approvedValue = money("approved_value");
    return {
      from,
      to,
      submitted,
      approved,
      booked,
      declined: sum("declined"),
      inReview: sum("in_review"),
      approvalRate: rate(approved, submitted),
      bookingRate: rate(booked, approved),
      bookedValue: money("booked_value").toFixed(2),
      paths: {
        auto: sum("auto"),
        afterReview: sum("after_review"),
        straightThroughRate: rate(sum("auto"), approved),
      },
      value: {
        requested: money("requested").toFixed(2),
        approved: approvedValue.toFixed(2),
        booked: money("booked_value").toFixed(2),
        counterOfferReduction: money("approved_requested").minus(approvedValue).toFixed(2),
      },
      daily,
      outages,
      stalls: (Object.keys(STALL_STAGES) as StallStage[]).map((stage) => ({
        stage,
        count: rows.reduce((t, r) => t + r[stage], 0),
      })),
      products: rows.map((r) => ({
        code: r.code,
        name: r.name,
        submitted: r.submitted,
        approved: r.approved,
        approvalRate: rate(r.approved, r.submitted),
        booked: r.booked,
        bookedValue: new Decimal(r.booked_value).toFixed(2),
      })),
    };
  }

  /**
   * The period's applications waiting on one step (spec "Stalled cases list"), longest waiting
   * first. Names applicants, so it needs `application.view` as well as `reports.view` (the
   * guard passes on any listed key, so the second check is here).
   */
  async stalledCases(me: Principal, query: Record<string, unknown>): Promise<StalledCase[]> {
    if (!me.permissions.includes("application.view")) throw problems.forbidden("application.view");
    const stage = typeof query.stage === "string" ? query.stage : "";
    if (!isStallStage(stage))
      throw problems.validation([{ field: "stage", code: "stage_invalid" }]);
    const { from, to } = this.period(query);
    const rows = await this.db.query<
      {
        id: string;
        reference: string;
        applicant: string;
        amount: string;
        since: Date;
        days_waiting: number;
      }[]
    >(
      `SELECT a.id, a.reference, ap.full_name AS applicant,
              COALESCE(ro.amount, a.amount)::text AS amount,
              COALESCE(e.since, a.created_at) AS since,
              floor(extract(epoch FROM now() - COALESCE(e.since, a.created_at)) / 86400)::int
                AS days_waiting
         FROM applications a
         JOIN applicants ap ON ap.id = a.applicant_id
         ${OFFER_JOIN}
         LEFT JOIN LATERAL (SELECT max(ev.at) AS since FROM application_events ev
                             WHERE ev.application_id = a.id) e ON true
        WHERE a.tenant_id = $1
          AND (a.created_at AT TIME ZONE 'Asia/Manila')::date BETWEEN $2::date AND $3::date
          AND a.status = $4
        ORDER BY since, a.reference
        LIMIT 100`,
      [me.tenantId, from, to, STALL_STAGES[stage]],
    );
    return rows.map((r) => ({
      id: r.id,
      reference: r.reference,
      applicant: r.applicant,
      amount: new Decimal(r.amount).toFixed(2),
      since: new Date(r.since).toISOString(),
      daysWaiting: r.days_waiting,
    }));
  }

  /** The period from the query: YYYY-MM-DD days; default the last 30 days ending today. */
  private period(query: Record<string, unknown>): { from: string; to: string } {
    const text = (key: string) => {
      const v = query[key];
      return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
    };
    const errors: ProblemFieldError[] = [];
    const rawTo = text("to");
    const rawFrom = text("from");
    if (rawFrom && !isCalendarDay(rawFrom)) errors.push({ field: "from", code: "date_invalid" });
    if (rawTo && !isCalendarDay(rawTo)) errors.push({ field: "to", code: "date_invalid" });
    if (errors.length) throw problems.validation(errors);
    // Default: the last 30 days ending today (the bank's calendar).
    const to = rawTo ?? this.clock.today();
    const from = rawFrom ?? daysBefore(to, 29);
    if (from > to) throw problems.validation([{ field: "from", code: "date_range_invalid" }]);
    return { from, to };
  }
}

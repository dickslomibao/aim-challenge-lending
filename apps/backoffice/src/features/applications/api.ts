import { toSearchParams, type ListView } from "@/lib/table/list-view";

import {
  closingLists,
  decisionSources,
  historyActions,
  type Agreement,
  type Applicant,
  type ApplicationDetail,
  type ApplicationSummary,
  type Booking,
  type ClosingList,
  type DecisionOutcome,
  type DecisionSource,
  type Disclosure,
  type HistoryAction,
  type InfoItem,
  type InfoRequest,
  type Recommendation,
  infoItems,
  signatureChannels,
  type SignatureChannel,
} from "./types";

/** Shapes returned by the API (packages/base ApplicationsService). */
export type ApplicantDto = Applicant;
export type ApplicationSummaryDto = ApplicationSummary;
export type ApplicationDetailDto = Omit<
  ApplicationSummary,
  "applicant" | "product" | "booking" | "recommendation"
> & {
  applicant: Applicant;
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
  offer: Disclosure | null;
  agreement: Agreement | null;
  booking: Booking | null;
  recommendation: Recommendation | null;
  recommendations: Recommendation[];
  infoRequests: InfoRequest[];
  decision: {
    outcome: DecisionOutcome;
    score: number | null;
    grade: string | null;
    band: string | null;
    rate: string | null;
    monthlyPayment: string | null;
    reasonCodes: { code: string; type: string; staff: string }[];
    unavailable: string[];
    ruleSet: { id: string; version: number };
    ruleResults: ApplicationDetail["decision"]["ruleResults"];
    scoreLines: ApplicationDetail["decision"]["scoreLines"];
    inputs: ApplicationDetail["decision"]["inputs"];
    decidedAt: string;
  };
  history: {
    at: string;
    actor: { id: string; name: string } | null;
    action: string;
    detail: {
      outcome?: string;
      reasonCodes?: string[];
      reason?: string;
      envelopeId?: string;
      signerName?: string;
      channel?: string;
      to?: string | null;
      note?: string;
      verifiedMonthlyIncome?: string;
      reasonCode?: string;
      items?: string[];
      automatic?: boolean;
      amount?: string | null;
      disbursementAccount?: string;
      accountNumber?: string;
      disbursementReference?: string;
    };
  }[];
};

/** One query-key factory for the feature (ADR-002 R3). */
/** The filters each list keeps in the URL (spec "View in the URL"). */
export const applicationFilters = ["status", "product", "from", "to"] as const;
export const closingFilters = ["status", "limit", "from", "to"] as const;
export type ApplicationsView = ListView<(typeof applicationFilters)[number]>;
export type ClosingView = ListView<(typeof closingFilters)[number]>;

/** One page of the list from the API's paged form. */
export type ApplicationsPageDto = {
  items: ApplicationSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
};

/** `/applications?…` for a list view; page and page size are always sent (the paged form). */
export const applicationsPagePath = (view: ApplicationsView) =>
  `/applications?${toSearchParams({ ...view }).toString()}`;

/** A closing list's view: its own statuses unless the status filter narrows them. */
export const closingPagePath = (list: ClosingList, view: ClosingView) =>
  `/applications?${toSearchParams({ ...view, status: view.status || closingLists[list].join(",") }).toString()}`;

export const applicationsKeys = {
  all: ["applications"] as const,
  list: () => [...applicationsKeys.all, "list"] as const,
  page: (view: ApplicationsView) => [...applicationsKeys.all, "page", view] as const,
  closingPage: (list: ClosingList, view: ClosingView) =>
    [...applicationsKeys.all, "closing", list, view] as const,
  detail: (id: string) => [...applicationsKeys.all, "detail", id] as const,
  closing: (list: string) => [...applicationsKeys.all, "closing", list] as const,
  nextSteps: () => [...applicationsKeys.all, "next-steps"] as const,
  reviewReasons: () => [...applicationsKeys.all, "review-reasons"] as const,
  applicants: () => [...applicationsKeys.all, "applicants"] as const,
  schedule: (id: string) => [...applicationsKeys.all, "schedule", id] as const,
};

const outcomes: DecisionOutcome[] = ["approved", "referred", "declined"];
const isOutcome = (v: unknown): v is DecisionOutcome => outcomes.some((s) => s === v);
const isAction = (v: string): v is HistoryAction => historyActions.some((a) => a === v);
const isChannel = (v: unknown): v is SignatureChannel => signatureChannels.some((c) => c === v);
const isSource = (v: string): v is DecisionSource => decisionSources.some((s) => s === v);

export const toApplicationDetail = (dto: ApplicationDetailDto): ApplicationDetail => ({
  id: dto.id,
  reference: dto.reference,
  status: dto.status,
  applicant: dto.applicant,
  product: { code: dto.product.code, name: dto.product.name },
  productVersion: dto.product.version,
  amount: dto.amount,
  tenorMonths: dto.tenorMonths,
  approvedTerms: dto.approvedTerms,
  createdAt: dto.createdAt,
  purpose: dto.purpose,
  monthlyIncome: dto.monthlyIncome,
  termsVersion: dto.consents.termsVersion,
  createdBy: dto.createdBy,
  decision: {
    outcome: dto.decision.outcome,
    score: dto.decision.score,
    grade: dto.decision.grade,
    rate: dto.decision.rate,
    monthlyPayment: dto.decision.monthlyPayment,
    reasonCodes: dto.decision.reasonCodes,
    // Unknown sources from a newer API are dropped rather than shown as raw keys.
    unavailable: dto.decision.unavailable.filter(isSource),
    ruleSetVersion: dto.decision.ruleSet.version,
    ruleResults: dto.decision.ruleResults,
    scoreLines: dto.decision.scoreLines,
    inputs: dto.decision.inputs,
    decidedAt: dto.decision.decidedAt,
  },
  offer: dto.offer,
  agreement: dto.agreement,
  booking: dto.booking,
  recommendation: dto.recommendation,
  recommendations: dto.recommendations,
  infoRequests: dto.infoRequests,
  // Actions from a newer API are dropped rather than shown as raw keys.
  history: dto.history.flatMap((e) =>
    isAction(e.action)
      ? [
          {
            at: e.at,
            actor: e.actor,
            action: e.action,
            outcome: isOutcome(e.detail.outcome) ? e.detail.outcome : null,
            // A recommendation carries one reason code; the decision carries a list.
            reasonCodes: e.detail.reasonCodes ?? (e.detail.reasonCode ? [e.detail.reasonCode] : []),
            note:
              e.action === "sent_for_signature" || e.action === "recommended"
                ? null
                : (e.detail.note ??
                  e.detail.accountNumber ??
                  e.detail.envelopeId ??
                  e.detail.reason ??
                  null),
            // Older signed events have no signer name: the borrower is the applicant.
            account: e.detail.disbursementAccount ?? null,
            signer: e.action === "signed" ? (e.detail.signerName ?? dto.applicant.name) : null,
            automatic: e.detail.automatic === true,
            items: (e.detail.items ?? []).filter((i): i is InfoItem =>
              infoItems.some((k) => k === i),
            ),
            amount:
              e.action === "info_received"
                ? (e.detail.verifiedMonthlyIncome ?? null)
                : e.action === "recommended"
                  ? (e.detail.amount ?? null)
                  : null,
            delivery: isChannel(e.detail.channel)
              ? { channel: e.detail.channel, to: e.detail.to ?? null }
              : null,
          },
        ]
      : [],
  ),
});

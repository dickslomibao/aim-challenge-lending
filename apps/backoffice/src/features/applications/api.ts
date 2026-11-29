import {
  decisionSources,
  historyActions,
  type Agreement,
  type Applicant,
  type ApplicationDetail,
  type ApplicationSummary,
  type Booking,
  type DecisionOutcome,
  type DecisionSource,
  type Disclosure,
  type HistoryAction,
  signatureChannels,
  type SignatureChannel,
} from "./types";

/** Shapes returned by the API (packages/base ApplicationsService). */
export type ApplicantDto = Applicant;
export type ApplicationSummaryDto = ApplicationSummary;
export type ApplicationDetailDto = Omit<ApplicationSummary, "applicant" | "product" | "booking"> & {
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
      disbursementAccount?: string;
      accountNumber?: string;
      disbursementReference?: string;
    };
  }[];
};

/** One query-key factory for the feature (ADR-002 R3). */
export const applicationsKeys = {
  all: ["applications"] as const,
  list: () => [...applicationsKeys.all, "list"] as const,
  detail: (id: string) => [...applicationsKeys.all, "detail", id] as const,
  closing: (list: string) => [...applicationsKeys.all, "closing", list] as const,
  nextSteps: () => [...applicationsKeys.all, "next-steps"] as const,
  applicants: () => [...applicationsKeys.all, "applicants"] as const,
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
  // Actions from a newer API are dropped rather than shown as raw keys.
  history: dto.history.flatMap((e) =>
    isAction(e.action)
      ? [
          {
            at: e.at,
            actor: e.actor,
            action: e.action,
            outcome: isOutcome(e.detail.outcome) ? e.detail.outcome : null,
            reasonCodes: e.detail.reasonCodes ?? [],
            note:
              e.action === "sent_for_signature"
                ? null
                : (e.detail.accountNumber ??
                  e.detail.disbursementAccount ??
                  e.detail.envelopeId ??
                  e.detail.reason ??
                  null),
            // Older signed events have no signer name: the borrower is the applicant.
            signer: e.action === "signed" ? (e.detail.signerName ?? dto.applicant.name) : null,
            delivery: isChannel(e.detail.channel)
              ? { channel: e.detail.channel, to: e.detail.to ?? null }
              : null,
          },
        ]
      : [],
  ),
});

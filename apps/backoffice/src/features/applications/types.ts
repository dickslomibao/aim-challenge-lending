/** Loan applications as the UI uses them. Amounts and rates stay decimal strings (ADR-003 R5). */
export const applicationStatuses = [
  "approved",
  "referred",
  "declined",
  "signed",
  "booking_requested",
  "booking_failed",
  "booked",
  "recommended",
] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];

/** The automated decision's outcome; the status moves on from it after approval. */
export type DecisionOutcome = "approved" | "referred" | "declined";

export const historyActions = [
  "submitted",
  "decided",
  "signed",
  "signature_failed",
  "booking_requested",
  "booking_failed",
  "booked",
  "sent_for_signature",
  "info_requested",
  "info_received",
  "recommended",
  "approval_approved",
  "approval_declined",
  "approval_returned",
] as const;
export type HistoryAction = (typeof historyActions)[number];

/** Disclosure statement of an approved offer (total cost of credit before signing). */
export type Disclosure = {
  amount: string;
  tenorMonths: number;
  rate: string;
  monthlyPayment: string;
  totalRepayable: string;
  totalInterest: string;
  termsVersion: string;
};

export type Agreement = {
  disclosure: Disclosure;
  documentHash: string;
  envelopeId: string;
  certificate: string;
  signedAt: string;
  /** The officer who retried the send; null when the system sent it on approval. */
  sentBy: { id: string; name: string } | null;
  /** Null for agreements signed before the channel was recorded. */
  channel: SignatureChannel | null;
  sentTo: string | null;
  sentAt: string | null;
};

export type Booking = {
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

export const decisionSources = ["bureau", "kycAml", "coreCustomer"] as const;
export type DecisionSource = (typeof decisionSources)[number];

export type Applicant = {
  id: string;
  name: string;
  dateOfBirth: string;
  employer: string;
  email: string | null;
  mobile: string | null;
  /** The account the borrower chose for the disbursement; booking pays out to it. */
  disbursementAccount: string | null;
};

/** How the disclosure reaches the borrower for e-signature. */
export const signatureChannels = ["email", "sms", "in_branch"] as const;
export type SignatureChannel = (typeof signatureChannels)[number];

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
  /** What was recommended and by whom, while a recommendation exists (Approvals list). */
  recommendation: { outcome: RecommendationOutcome; amount: string | null; by: string } | null;
  /** The terms an approver approved; null otherwise. `amount`/`tenorMonths` stay as requested. */
  approvedTerms: ApprovedTerms | null;
};

export type ApprovedTerms = { amount: string; tenorMonths: number };

/** What the pages show: the approved terms once approved, else the request. */
export const shownTerms = (a: {
  amount: string;
  tenorMonths: number;
  approvedTerms: ApprovedTerms | null;
}): ApprovedTerms => a.approvedTerms ?? { amount: a.amount, tenorMonths: a.tenorMonths };

export const recommendationOutcomes = ["approve", "counter_offer", "decline"] as const;
export type RecommendationOutcome = (typeof recommendationOutcomes)[number];

/** The officer's recommendation on a referred case and the approver's decision on it. */
export type Recommendation = {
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

/** Documents a loan officer can request on a referred case (F2 step 3); no files are uploaded. */
export const infoItems = [
  "bank_statements_3m",
  "payslips_3m",
  "employment_certificate",
  "valid_id",
  "proof_of_billing",
  "income_tax_return",
] as const;
export type InfoItem = (typeof infoItems)[number];

/** One requested document and whether it has arrived. */
export type InfoRequest = {
  item: InfoItem;
  requestedAt: string;
  requestedBy: { id: string; name: string };
  receivedAt: string | null;
  receivedBy: { id: string; name: string } | null;
};

/** A reason code the officer can give with a recommendation. */
export type ReviewReason = {
  code: string;
  type: "override" | "counterOffer" | "decline";
  staff: string;
};

/** The booking as the closing work lists show it (names, not ids). */
export type BookingSummary = {
  status: "requested" | "failed" | "booked";
  disbursementAccount: string;
  requestedBy: string;
  checkedBy: string | null;
  coreAccountNumber: string | null;
  disbursementReference: string | null;
  failureReason: "outage" | "timeout" | null;
  bookedAt: string | null;
};

/** Closing and booking work lists and the statuses each shows. */
export const closingLists = {
  booking: ["signed", "booking_requested"],
  disbursements: ["booked"],
  exceptions: ["booking_failed"],
  queues: ["referred"],
  approvals: ["recommended"],
} as const satisfies Record<string, readonly ApplicationStatus[]>;
export type ClosingList = keyof typeof closingLists;

export type RuleResult = {
  code: string;
  name: string;
  type: "knockout" | "referral";
  result: "passed" | "failed" | "not_evaluated";
  value: string | null;
};

export type Decision = {
  outcome: DecisionOutcome;
  score: number | null;
  grade: string | null;
  rate: string | null;
  monthlyPayment: string | null;
  reasonCodes: { code: string; type: string; staff: string }[];
  unavailable: DecisionSource[];
  ruleSetVersion: number;
  ruleResults: RuleResult[];
  scoreLines: { factor: string; name: string; points: number }[];
  inputs: {
    applicationDate: string;
    ageYears: number;
    yearsAsCustomer: number;
    dtiPercent: string | null;
    bureau: { file: string; historyMonths: number; monthlyDebts: string } | null;
    kycAml: { identityVerified: boolean; watchlistHit: boolean } | null;
    customer: { customerSince: string; salaryMonthsLast6: number } | null;
  };
  decidedAt: string;
};

export type HistoryEntry = {
  at: string;
  actor: { id: string; name: string } | null;
  action: HistoryAction;
  outcome: DecisionOutcome | null;
  reasonCodes: string[];
  /** Failure reason, envelope, account or disbursement reference, when the event has one. */
  note: string | null;
  /** The disbursement account of a booking request, shown masked. */
  account: string | null;
  /** Who signed (the borrower), for a signed event. */
  signer: string | null;
  /** How it was sent, for a sent-for-signature event. */
  delivery: { channel: SignatureChannel; to: string | null } | null;
  /** Verified income (information received) or recommended amount, when the event has one. */
  amount: string | null;
  /** Documents requested or received, for the information events. */
  items: InfoItem[];
  /** True when the system did it on approval (e-signature sends). */
  automatic: boolean;
};

export type ApplicationDetail = Omit<
  ApplicationSummary,
  "applicant" | "booking" | "recommendation"
> & {
  applicant: Applicant;
  productVersion: number;
  purpose: string;
  monthlyIncome: string;
  termsVersion: string;
  createdBy: { id: string; name: string };
  decision: Decision;
  offer: Disclosure | null;
  agreement: Agreement | null;
  booking: Booking | null;
  recommendation: Recommendation | null;
  /** Every round, oldest first; returned rounds keep their reason for return. */
  recommendations: Recommendation[];
  /** Documents requested from the borrower and whether each has arrived. */
  infoRequests: InfoRequest[];
  history: HistoryEntry[];
};

/** Outcome of an after-approval action (e-sign, request booking, release booking). */
export type StepResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "validation"
        | "forbidden"
        | "makerChecker"
        | "authority"
        | "conflict"
        | "unavailable"
        | "unknown";
      fieldErrors?: { field: string; code: string }[];
    };

/** Outcome of the create mutation: the new application, or what to show on the form. */
export type CreateResult =
  | { ok: true; id: string; reference: string; status: ApplicationStatus }
  | {
      ok: false;
      reason: "validation" | "forbidden" | "conflict" | "unknown";
      fieldErrors?: { field: string; code: string }[];
    };

/** Cases waiting for the signed-in user, keyed by sidebar item (`nav.items.*`). */
export type NextStepCounts = {
  applications: number;
  booking: number;
  bookingExceptions: number;
  workQueues: number;
  approvals: number;
};

/** Permissions that can leave a case waiting for this user (the sidebar counts follow them). */
export const nextStepPermissions = [
  "application.create",
  "booking.create",
  "booking.check",
  "terms.recommend",
  "application.approve",
];

/** True when the user can see applications and act on at least one step. */
export const hasNextSteps = (permissions: readonly string[]) =>
  permissions.includes("application.view") &&
  nextStepPermissions.some((p) => permissions.includes(p));

/** One instalment of a booked loan's schedule, as core keeps it. Money as decimal strings. */
export type Instalment = {
  number: number;
  /** YYYY-MM-DD */
  dueDate: string;
  payment: string;
  principal: string;
  interest: string;
  balance: string;
};

/** A booked loan's repayment schedule, read live from core and checked against the signed terms. */
export type RepaymentSchedule = {
  accountNumber: string;
  readAt: string;
  instalments: Instalment[];
  totals: { payment: string; principal: string; interest: string };
  reconciled: boolean;
};

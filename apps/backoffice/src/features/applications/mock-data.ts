import type { ApplicantDto, ApplicationDetailDto, ApplicationSummaryDto } from "./api";
import type { RepaymentSchedule } from "./types";

/** The seeded applicants as GET /applicants returns them. Test fixture. */
export const mockApplicants: ApplicantDto[] = [
  {
    id: "50000000-0000-4000-8000-000000000002",
    name: "Joel Reyes",
    dateOfBirth: "1996-02-20",
    employer: "Freelance designer",
    email: "joel.reyes@example.test",
    mobile: "+63 917 555 0102",
    disbursementAccount: "009876543210",
  },
  {
    id: "50000000-0000-4000-8000-000000000001",
    name: "Maria Santos",
    dateOfBirth: "1990-05-12",
    employer: "Ayala Land Inc.",
    email: "maria.santos@example.test",
    mobile: "+63 917 555 0101",
    disbursementAccount: "001234567890",
  },
  {
    id: "50000000-0000-4000-8000-000000000003",
    name: "Rosa Villanueva",
    dateOfBirth: "1979-09-03",
    employer: "Villanueva Trading",
    email: "rosa.villanueva@example.test",
    mobile: "+63 917 555 0103",
    disbursementAccount: "005551234567",
  },
];

const rules = (
  results: Partial<Record<string, ["passed" | "failed" | "not_evaluated", string | null]>>,
) =>
  (
    [
      ["KO_AGE", "Age", "knockout"],
      ["KO_SANCTIONS", "Sanctions and AML", "knockout"],
      ["KO_DEFAULT", "Existing default", "knockout"],
      ["REF_DTI_ABOVE_CAP", "Debt-to-income", "referral"],
      ["REF_THIN_FILE", "Bureau file", "referral"],
      ["REF_AMOUNT_ABOVE_AUTO", "Auto-approve limit", "referral"],
      ["REF_IDENTITY", "Identity", "referral"],
    ] as const
  ).map(([code, name, type]) => {
    const [result, value] = results[code] ?? ["passed", null];
    return { code, name, type, kind: code, result, value };
  });

const base = {
  product: { code: "PL", name: "Personal loan", version: 6 },
  purpose: "Home improvement",
  consents: {
    creditCheck: true,
    dataProcessing: true,
    termsVersion: "v3.2",
    consentedAt: "2026-11-28T02:42:07.000Z",
  },
  createdBy: { id: "u-paolo", name: "Paolo Tan" },
  createdAt: "2026-11-28T02:42:07.000Z",
  offer: null,
  agreement: null,
  booking: null,
  recommendation: null,
  recommendations: [],
  infoRequests: [],
  approvedTerms: null,
};

/** Maria's disclosure: ₱8,050.00 a month over 24 months. */
export const mariaDisclosure = {
  amount: "150000.00",
  tenorMonths: 24,
  rate: "1.20",
  monthlyPayment: "8050.00",
  totalRepayable: "193200.00",
  totalInterest: "43200.00",
  termsVersion: "v3.2",
};

/** Maria's F1 application: auto-approved, 746, grade A. */
export const mariaApproved: ApplicationDetailDto = {
  ...base,
  id: "a-1001",
  reference: "APP-1001",
  status: "approved",
  offer: mariaDisclosure,
  applicant: mockApplicants[1]!,
  amount: "150000.00",
  tenorMonths: 24,
  monthlyIncome: "78000.00",
  decision: {
    outcome: "approved",
    score: 746,
    grade: "A",
    band: "autoApprove",
    rate: "1.20",
    monthlyPayment: "8050.00",
    reasonCodes: [],
    unavailable: [],
    ruleSet: { id: "rs-1", version: 1 },
    ruleResults: rules({ KO_AGE: ["passed", "36 years"], REF_DTI_ABOVE_CAP: ["passed", "20.19%"] }),
    scoreLines: [
      { factor: "years", name: "Years as a customer", points: 66 },
      { factor: "bureauFile", name: "Bureau file", points: 45 },
      { factor: "dti", name: "Debt-to-income", points: 45 },
      { factor: "salaryInflows", name: "Regular salary inflows", points: 30 },
      { factor: "missedPayment", name: "Recent missed payment", points: 0 },
    ],
    inputs: {
      applicationDate: "2026-11-28",
      ageYears: 36,
      yearsAsCustomer: 6,
      dtiPercent: "20.19",
      bureau: { file: "full", historyMonths: 96, monthlyDebts: "6500.00" },
      kycAml: { identityVerified: true, watchlistHit: false },
      customer: { customerSince: "2020-03-15", salaryMonthsLast6: 6 },
    },
    decidedAt: "2026-11-28T02:42:08.000Z",
  },
  history: [
    {
      at: "2026-11-28T02:42:07.000Z",
      actor: { id: "u-paolo", name: "Paolo Tan" },
      action: "submitted",
      detail: {},
    },
    {
      at: "2026-11-28T02:42:08.000Z",
      actor: null,
      action: "decided",
      detail: { outcome: "approved", reasonCodes: [] },
    },
  ],
};

/** Joel's F2 application: referred, 610, grade C, grey zone and thin file. */
export const joelReferred: ApplicationDetailDto = {
  ...base,
  id: "a-1002",
  reference: "APP-1002",
  status: "referred",
  applicant: mockApplicants[0]!,
  amount: "200000.00",
  tenorMonths: 36,
  monthlyIncome: "60000.00",
  decision: {
    outcome: "referred",
    score: 610,
    grade: "C",
    band: "refer",
    rate: null,
    monthlyPayment: null,
    reasonCodes: [
      { code: "REF_GREY_ZONE", type: "refer", staff: "Score in the referral band (600 to 699)." },
      {
        code: "REF_THIN_FILE",
        type: "refer",
        staff: "Thin bureau file: under 12 months of history.",
      },
    ],
    unavailable: [],
    ruleSet: { id: "rs-1", version: 1 },
    ruleResults: rules({ REF_THIN_FILE: ["failed", "7 months"] }),
    scoreLines: [
      { factor: "years", name: "Years as a customer", points: 0 },
      { factor: "bureauFile", name: "Bureau file", points: 5 },
      { factor: "dti", name: "Debt-to-income", points: 45 },
      { factor: "salaryInflows", name: "Regular salary inflows", points: 0 },
      { factor: "missedPayment", name: "Recent missed payment", points: 0 },
    ],
    inputs: {
      applicationDate: "2026-11-28",
      ageYears: 30,
      yearsAsCustomer: 0,
      dtiPercent: "19.26",
      bureau: { file: "thin", historyMonths: 7, monthlyDebts: "2000.00" },
      kycAml: { identityVerified: true, watchlistHit: false },
      customer: null,
    },
    decidedAt: "2026-11-28T02:43:01.000Z",
  },
  history: [
    {
      at: "2026-11-28T02:43:00.000Z",
      actor: { id: "u-paolo", name: "Paolo Tan" },
      action: "submitted",
      detail: {},
    },
    {
      at: "2026-11-28T02:43:01.000Z",
      actor: null,
      action: "decided",
      detail: { outcome: "referred", reasonCodes: ["REF_GREY_ZONE", "REF_THIN_FILE"] },
    },
  ],
};

/** Maria again while the bureau was down: referred for manual review, no score. */
export const mariaBureauDown: ApplicationDetailDto = {
  ...mariaApproved,
  id: "a-1003",
  reference: "APP-1003",
  status: "referred",
  decision: {
    ...mariaApproved.decision,
    outcome: "referred",
    score: null,
    grade: null,
    band: null,
    rate: null,
    monthlyPayment: null,
    reasonCodes: [
      {
        code: "REF_BUREAU_UNAVAILABLE",
        type: "refer",
        staff: "Credit bureau unavailable: routed to manual review.",
      },
    ],
    unavailable: ["bureau"],
    ruleResults: rules({
      KO_DEFAULT: ["not_evaluated", null],
      REF_DTI_ABOVE_CAP: ["not_evaluated", null],
      REF_THIN_FILE: ["not_evaluated", null],
      REF_AMOUNT_ABOVE_AUTO: ["not_evaluated", null],
      REF_IDENTITY: ["not_evaluated", null],
    }),
    scoreLines: [],
    inputs: { ...mariaApproved.decision.inputs, bureau: null, dtiPercent: null },
  },
  history: [
    mariaApproved.history[0]!,
    {
      ...mariaApproved.history[1]!,
      detail: { outcome: "referred", reasonCodes: ["REF_BUREAU_UNAVAILABLE"] },
    },
  ],
};

const agreement = {
  disclosure: mariaDisclosure,
  documentHash: "a".repeat(64),
  envelopeId: "ENV-000001",
  certificate: "CERT-000001-aaaaaaaaaaaa",
  signedAt: "2026-11-28T02:50:00.000Z",
  sentBy: null,
  channel: "email" as const,
  sentTo: "maria.santos@example.test",
  sentAt: "2026-11-28T02:49:00.000Z",
};
const requestedBooking = {
  status: "requested" as const,
  disbursementAccount: "001234567890",
  requestedBy: { id: "u-marco", name: "Marco Bautista" },
  requestedAt: "2026-11-28T03:00:00.000Z",
  checkedBy: null,
  coreAccountNumber: null,
  disbursementReference: null,
  failureReason: null,
  bookedAt: null,
};

/** Maria after she accepted and e-signed. */
export const mariaSigned: ApplicationDetailDto = {
  ...mariaApproved,
  status: "signed",
  offer: null,
  agreement,
  history: [
    ...mariaApproved.history,
    {
      at: agreement.sentAt,
      actor: null,
      action: "sent_for_signature",
      detail: { channel: "email", to: "maria.santos@example.test", automatic: true },
    },
    {
      at: agreement.signedAt,
      actor: null,
      action: "signed",
      detail: { envelopeId: "ENV-000001", signerName: "Maria Santos" },
    },
  ],
};

/** Marco has requested booking; a checker must release it. */
export const mariaRequested: ApplicationDetailDto = {
  ...mariaSigned,
  status: "booking_requested",
  booking: requestedBooking,
};

/** Core timed out while Lara released it. */
export const mariaBookingFailed: ApplicationDetailDto = {
  ...mariaRequested,
  status: "booking_failed",
  booking: {
    ...requestedBooking,
    status: "failed",
    failureReason: "timeout",
    checkedBy: { id: "u-lara", name: "Lara Gomez" },
  },
};

/** Booked in core and disbursed. */
export const mariaBooked: ApplicationDetailDto = {
  ...mariaRequested,
  status: "booked",
  booking: {
    ...requestedBooking,
    status: "booked",
    checkedBy: { id: "u-lara", name: "Lara Gomez" },
    coreAccountNumber: "LN-00000001",
    disbursementReference: "DSB-00000001",
    bookedAt: "2026-11-28T03:05:00.000Z",
  },
  history: [
    ...mariaSigned.history,
    {
      at: "2026-11-28T03:05:00.000Z",
      actor: { id: "u-lara", name: "Lara Gomez" },
      action: "booked",
      detail: { accountNumber: "LN-00000001", disbursementReference: "DSB-00000001" },
    },
  ],
};

/** Joel's first recommendation: a counter-offer by Paolo, awaiting approval. */
const joelRound1: NonNullable<ApplicationDetailDto["recommendation"]> = {
  round: 1,
  outcome: "counter_offer",
  amount: "120000.00",
  tenorMonths: 36,
  rate: "1.60",
  monthlyPayment: "5253.33",
  reason: {
    code: "CO_THIN_FILE_LIMIT",
    staff: "Lower amount while the credit history is short.",
  },
  note: "Thin file: lower amount while the credit history grows.",
  recommendedBy: { id: "u-paolo", name: "Paolo Tan" },
  recommendedAt: "2026-11-28T04:00:00.000Z",
  decision: null,
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
};

/** Joel's counter-offer recommended by Paolo, awaiting approval. */
export const joelRecommended: ApplicationDetailDto = {
  ...joelReferred,
  status: "recommended",
  recommendation: joelRound1,
  recommendations: [joelRound1],
  history: [
    ...joelReferred.history,
    {
      at: "2026-11-28T04:00:00.000Z",
      actor: { id: "u-paolo", name: "Paolo Tan" },
      action: "recommended",
      detail: { outcome: "counter_offer", amount: "120000.00", reasonCode: "CO_THIN_FILE_LIMIT" },
    },
  ],
};

/** Reason codes the officer can give (GET /applications/review-reasons). */
export const mockReviewReasons = [
  {
    code: "OVR_INCOME_VERIFIED",
    type: "override",
    staff: "Income verified from documents supports a different outcome.",
  },
  {
    code: "CO_AFFORDABILITY",
    type: "counterOffer",
    staff: "Lower amount or longer tenor keeps repayments affordable.",
  },
  {
    code: "CO_THIN_FILE_LIMIT",
    type: "counterOffer",
    staff: "Lower amount while the credit history is short.",
  },
  { code: "SC_LOW_SCORE", type: "decline", staff: "Score below 600." },
] as const;

export const mockApplicationDtos = [mariaBureauDown, joelReferred, mariaApproved];

/** A list row for one application, as GET /applications returns it. */
export const toSummaryDto = (a: ApplicationDetailDto): ApplicationSummaryDto => ({
  id: a.id,
  reference: a.reference,
  status: a.status,
  applicant: { id: a.applicant.id, name: a.applicant.name },
  product: { code: a.product.code, name: a.product.name },
  amount: a.amount,
  tenorMonths: a.tenorMonths,
  approvedTerms: a.approvedTerms,
  createdAt: a.createdAt,
  booking: a.booking
    ? {
        status: a.booking.status,
        disbursementAccount: a.booking.disbursementAccount,
        requestedBy: a.booking.requestedBy.name,
        checkedBy: a.booking.checkedBy?.name ?? null,
        coreAccountNumber: a.booking.coreAccountNumber,
        disbursementReference: a.booking.disbursementReference,
        failureReason: a.booking.failureReason,
        bookedAt: a.booking.bookedAt,
      }
    : null,
  recommendation: a.recommendation
    ? {
        outcome: a.recommendation.outcome,
        amount: a.recommendation.amount,
        by: a.recommendation.recommendedBy.name,
      }
    : null,
});

/** List rows for the details above, newest first. */
export const mockSummaries = mockApplicationDtos.map(toSummaryDto);

/** Rina returned round 1 ("Check the employer"); the case is referred again. */
export const joelReturned: ApplicationDetailDto = {
  ...joelReferred,
  recommendation: {
    ...joelRound1,
    decision: "returned",
    decidedBy: { id: "u-rina", name: "Rina Aquino" },
    decidedAt: "2026-11-28T05:00:00.000Z",
    decisionNote: "Check the employer",
  },
  recommendations: [
    {
      ...joelRound1,
      decision: "returned",
      decidedBy: { id: "u-rina", name: "Rina Aquino" },
      decidedAt: "2026-11-28T05:00:00.000Z",
      decisionNote: "Check the employer",
    },
  ],
};

/** Round 2 after the return: ₱100,000, awaiting approval; round 1 keeps its reason. */
export const joelRound2: ApplicationDetailDto = {
  ...joelRecommended,
  recommendation: { ...joelRound1, round: 2, amount: "100000.00", monthlyPayment: "4377.78" },
  recommendations: [
    joelReturned.recommendations[0]!,
    { ...joelRound1, round: 2, amount: "100000.00", monthlyPayment: "4377.78" },
  ],
};

/** An add-on schedule as the simulated core builds it (equal payments, rounding in the last one). */
export function mockSchedule(
  amount: number,
  months: number,
  payment: string,
  firstDue: [number, number, number],
): RepaymentSchedule {
  const even = Math.round((amount / months) * 100) / 100;
  const pad = (n: number) => String(n).padStart(2, "0");
  let paid = 0;
  const instalments = Array.from({ length: months }, (_, i) => {
    const principal =
      i < months - 1 ? even : Math.round((amount - even * (months - 1)) * 100) / 100;
    paid = Math.round((paid + principal) * 100) / 100;
    const total = firstDue[1] - 1 + i;
    const year = firstDue[0] + Math.floor(total / 12);
    return {
      number: i + 1,
      dueDate: `${year}-${pad((total % 12) + 1)}-${pad(firstDue[2])}`,
      payment,
      principal: principal.toFixed(2),
      interest: (Number(payment) - principal).toFixed(2),
      balance: (amount - paid).toFixed(2),
    };
  });
  const sum = (k: "payment" | "principal" | "interest") =>
    instalments.reduce((t, r) => t + Math.round(Number(r[k]) * 100), 0) / 100;
  return {
    accountNumber: "LN-00000001",
    readAt: "2026-11-28T10:00:00.000Z",
    instalments,
    totals: {
      payment: sum("payment").toFixed(2),
      principal: sum("principal").toFixed(2),
      interest: sum("interest").toFixed(2),
    },
    reconciled: true,
  };
}

/** Maria's booked loan: 24 × ₱8,050.00 from 28 December 2026. */
export const mariaSchedule = mockSchedule(150000, 24, "8050.00", [2026, 12, 28]);

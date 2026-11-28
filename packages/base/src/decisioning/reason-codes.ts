/**
 * Reason-code catalogue (defined in code and seeded, like permissions): every decline, referral,
 * override and counter-offer carries one, and each needs code that raises it. Staff wording
 * appears on the case; borrower wording is plain and never shows internal scores.
 */
export const REASON_TYPES = ["decline", "refer", "override", "counterOffer"] as const;
export type ReasonType = (typeof REASON_TYPES)[number];

export const REASON_CODES = [
  {
    code: "KO_AGE",
    type: "decline",
    staff: "Applicant's age is outside 21 to 65.",
    borrower: "Your application does not meet our lending requirements.",
  },
  {
    code: "KO_SANCTIONS",
    type: "decline",
    staff: "Sanctions or AML watchlist hit; AML escalation opened.",
    borrower: "Your application does not meet our lending requirements.",
  },
  {
    code: "KO_DEFAULT",
    type: "decline",
    staff: "Default reported in the last 12 months.",
    borrower: "Your recent repayment history does not meet our requirements.",
  },
  {
    code: "SC_LOW_SCORE",
    type: "decline",
    staff: "Score below 600.",
    borrower: "We are unable to approve your application at this time.",
  },
  {
    code: "REF_GREY_ZONE",
    type: "refer",
    staff: "Score in the referral band (600 to 699).",
    borrower: "A loan officer is reviewing your application.",
  },
  {
    code: "REF_DTI_ABOVE_CAP",
    type: "refer",
    staff: "Debt-to-income above 40% with this loan.",
    borrower: "Your current repayments are high compared with your income.",
  },
  {
    code: "REF_THIN_FILE",
    type: "refer",
    staff: "Thin bureau file: under 12 months of history.",
    borrower: "We could not confirm enough credit history.",
  },
  {
    code: "REF_AMOUNT_ABOVE_AUTO",
    type: "refer",
    staff: "Amount above the product's auto-approve limit.",
    borrower: "A loan officer is reviewing your application.",
  },
  {
    code: "REF_IDENTITY",
    type: "refer",
    staff: "Identity not verified by the KYC check.",
    borrower: "We need to confirm your identity.",
  },
  {
    code: "REF_BUREAU_UNAVAILABLE",
    type: "refer",
    staff: "Credit bureau unavailable: routed to manual review.",
    borrower: "A loan officer is reviewing your application.",
  },
  {
    code: "REF_KYC_UNAVAILABLE",
    type: "refer",
    staff: "KYC and AML unavailable: routed to manual review.",
    borrower: "A loan officer is reviewing your application.",
  },
  {
    code: "REF_CORE_UNAVAILABLE",
    type: "refer",
    staff: "Core banking customer profile unavailable: routed to manual review.",
    borrower: "A loan officer is reviewing your application.",
  },
  {
    code: "OVR_INCOME_VERIFIED",
    type: "override",
    staff: "Income verified from documents supports a different outcome.",
    borrower: "We verified your income.",
  },
  {
    code: "OVR_RELATIONSHIP",
    type: "override",
    staff: "Existing relationship with the bank supports a different outcome.",
    borrower: "We considered your history with the bank.",
  },
  {
    code: "CO_AFFORDABILITY",
    type: "counterOffer",
    staff: "Lower amount or longer tenor keeps repayments affordable.",
    borrower: "We can offer a different amount or term that fits your income.",
  },
  {
    code: "CO_THIN_FILE_LIMIT",
    type: "counterOffer",
    staff: "Lower amount while the credit history is short.",
    borrower: "We can offer a lower amount while your credit history grows.",
  },
] as const satisfies readonly { code: string; type: ReasonType; staff: string; borrower: string }[];

export type ReasonCodeKey = (typeof REASON_CODES)[number]["code"];

/** Codes used when a service does not answer: the case goes to manual review. */
export const UNAVAILABLE_CODES = [
  "REF_BUREAU_UNAVAILABLE",
  "REF_KYC_UNAVAILABLE",
  "REF_CORE_UNAVAILABLE",
] as const satisfies readonly ReasonCodeKey[];

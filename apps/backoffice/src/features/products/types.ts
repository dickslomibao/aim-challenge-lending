/**
 * UI types for Configuration › Products (PRD LND-PC-001, LND-PC-002). A lending product
 * references a core banking product and adds origination attributes. The MVP seeds one
 * unsecured Personal loan; secured lending (collateral rules, LND-PC-009) is deferred. Amounts
 * are decimal strings (ADR-003 R5); tenors are whole months.
 */
export const channels = ["mobile", "web", "branch"] as const;
export type Channel = (typeof channels)[number];

export type ProductStatus = "published";

/** Risk grades from decisioning; A is the lowest risk. */
export const riskGrades = ["A", "B", "C", "D", "E"] as const;
export type RiskGrade = (typeof riskGrades)[number];

export type LoanProduct = {
  /** Stable product code, e.g. "PL". */
  code: string;
  name: string;
  /** Core banking product it references (PRD P2); name is null when the core did not answer. */
  coreProduct: { code: string; name: string | null };
  /** False when the core catalogue was unavailable for this read. */
  coreAvailable: boolean;
  /** Always false in the MVP; secured lending is deferred. */
  secured: boolean;
  minAmount: string;
  maxAmount: string;
  /** Above this amount an auto-approve score is referred instead. Decimal string. */
  autoApproveMaxAmount: string;
  minTenorMonths: number;
  maxTenorMonths: number;
  channels: Channel[];
  /**
   * Monthly add-on interest rate in percent per risk grade (LND-PC-002, minimal), e.g. "1.60".
   * A grade without a rate is missing from the record.
   * Interest = principal × rate × months; the core calculates the schedule (PRD P2).
   */
  rates: Partial<Record<RiskGrade, string>>;
  status: ProductStatus;
  version: number;
  /** ISO timestamp. */
  effectiveFrom: string;
};

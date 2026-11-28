/**
 * UI types for Configuration › Decisioning (read-only). Structure follows the prototype's
 * decision logic: one versioned rule set with knockout rules, a simple scorecard, bands, grades
 * and referral rules. Rule and reason-code wording is configuration data (seeded, later from the
 * API); fixed labels live in messages/en.json under `decisioning`.
 */
export const dataSources = ["applicant", "kycAml", "bureau", "coreCustomer", "product"] as const;
export type DataSource = (typeof dataSources)[number];

export const ruleTypes = ["knockout", "referral"] as const;
export type RuleType = (typeof ruleTypes)[number];

export type PolicyRule = {
  /** Reason code recorded when the rule fails, e.g. "KO_AGE". */
  code: string;
  type: RuleType;
  /** 1 = runs first; knockouts run before the score. */
  order: number;
  name: string;
  passesWhen: string;
  sources: DataSource[];
};

/** One line of a scorecard factor, e.g. "Thin file" = +5. */
export type FactorPoints = { when: string; points: number; perYear?: boolean };

export type ScoreFactor = {
  key: string;
  name: string;
  sources: DataSource[];
  points: FactorPoints[];
};

export type Scorecard = {
  base: number;
  scale: { min: number; max: number };
  factors: ScoreFactor[];
};

export const outcomes = ["decline", "refer", "autoApprove"] as const;
export type Outcome = (typeof outcomes)[number];

export type ScoreBand = {
  outcome: Outcome;
  /** Inclusive; null = the scale minimum. */
  minScore: number | null;
  /** Inclusive; null = the scale maximum. */
  maxScore: number | null;
};

export type Grade = { grade: string; minScore: number | null; maxScore: number | null };

export type RuleSet = {
  version: number;
  rules: PolicyRule[];
  scorecard: Scorecard;
  bands: ScoreBand[];
  grades: Grade[];
};

export const reasonTypes = ["decline", "refer", "override", "counterOffer"] as const;
export type ReasonType = (typeof reasonTypes)[number];

export type ReasonCode = {
  code: string;
  type: ReasonType;
  /** What staff see on the case. */
  staff: string;
  /** Plain wording the borrower may see; never shows internal scores. */
  borrower: string;
};

/** A product's auto-approve limit (stored on the product version), shown with the rule. */
export type ProductLimit = { product: string; amount: string };

export type DecisioningConfig = {
  ruleSet: RuleSet;
  reasonCodes: ReasonCode[];
  /** Service outages refer to manual review with these codes. */
  unavailableCodes: string[];
  productLimits: ProductLimit[];
};

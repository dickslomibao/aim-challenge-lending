import Decimal from "decimal.js";

/**
 * The simple scorecard that stands in for the AI credit model (the prototype's points). Pure
 * functions over the seeded factor rows, so a decision can be reproduced from its inputs and the
 * rule set version. Money and percentages are decimal strings (ADR-003 R5).
 */
export type BureauFile = "full" | "thin" | "none";

export type ScoreInputs = {
  /** Full years as a customer of the bank (0 when not a customer). */
  yearsAsCustomer: number;
  bureauFile: BureauFile;
  /** Debt-to-income in percent with two decimals, e.g. "20.19". */
  dtiPercent: string;
  /** Months in the last 6 with a salary credit. */
  salaryMonthsLast6: number;
  missedPaymentsLast12Months: number;
};

export type FactorRow = {
  factor: string;
  condition: Record<string, unknown>;
  points: number;
  perYear: boolean;
};

export type ScoreLine = { factor: string; points: number };

/** Base plus each factor's points, kept within the scale. */
export function scoreApplicant(
  scorecard: { base: number; min: number; max: number; factors: FactorRow[] },
  inputs: ScoreInputs,
): { score: number; lines: ScoreLine[] } {
  const lines: ScoreLine[] = [];
  const rows = (factor: string) => scorecard.factors.filter((f) => f.factor === factor);
  const add = (factor: string, points: number) => lines.push({ factor, points });

  for (const row of rows("years")) {
    const cap = Number(row.condition.maxYears ?? Infinity);
    add("years", row.points * Math.min(inputs.yearsAsCustomer, cap));
  }
  const file = rows("bureauFile").find((r) => r.condition.file === inputs.bureauFile);
  add("bureauFile", file?.points ?? 0);

  const dti = new Decimal(inputs.dtiPercent);
  const dtiRow =
    rows("dti").find(
      (r) => r.condition.below !== undefined && dti.lt(r.condition.below as string),
    ) ?? rows("dti").find((r) => r.condition.below === undefined);
  add("dti", dtiRow?.points ?? 0);

  for (const row of rows("salaryInflows")) {
    add("salaryInflows", inputs.salaryMonthsLast6 >= Number(row.condition.months) ? row.points : 0);
  }
  for (const row of rows("missedPayment")) {
    add("missedPayment", inputs.missedPaymentsLast12Months > 0 ? row.points : 0);
  }

  const raw = lines.reduce((sum, l) => sum + l.points, scorecard.base);
  return { score: Math.max(scorecard.min, Math.min(scorecard.max, raw)), lines };
}

/** Add-on monthly payment: (principal + principal × rate% × months) ÷ months, two decimals. */
export function addOnMonthlyPayment(principal: string, monthlyRatePercent: string, months: number) {
  const p = new Decimal(principal);
  const interest = p.mul(monthlyRatePercent).div(100).mul(months);
  return p.plus(interest).div(months).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

/** (existing debts + payment) ÷ income in percent, two decimals. Income must be above zero. */
export function debtToIncomePercent(monthlyDebts: string, payment: string, monthlyIncome: string) {
  return new Decimal(monthlyDebts)
    .plus(payment)
    .div(monthlyIncome)
    .mul(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

/** Full years between two ISO dates (0 if `since` is null). */
export function fullYearsBetween(since: string | null, on: string): number {
  if (!since) return 0;
  const [sy, sm, sd] = since.split("-").map(Number) as [number, number, number];
  const [y, m, d] = on.split("-").map(Number) as [number, number, number];
  const years = y - sy - (m < sm || (m === sm && d < sd) ? 1 : 0);
  return Math.max(0, years);
}

type Range = { minScore: number | null; maxScore: number | null };
const within = (score: number, r: Range) =>
  (r.minScore === null || score >= r.minScore) && (r.maxScore === null || score <= r.maxScore);

/** The grade whose range holds the score. */
export function gradeFor<T extends Range & { grade: string }>(score: number, grades: T[]) {
  return grades.find((g) => within(score, g))?.grade ?? null;
}

/** The band outcome whose range holds the score. */
export function bandFor<T extends Range & { outcome: string }>(score: number, bands: T[]) {
  return bands.find((b) => within(score, b))?.outcome ?? null;
}

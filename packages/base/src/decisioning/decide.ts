import type { BureauReport, CustomerProfile, KycAmlResult } from "@whitebank/contracts";
import Decimal from "decimal.js";

import {
  addOnMonthlyPayment,
  bandFor,
  debtToIncomePercent,
  fullYearsBetween,
  gradeFor,
  scoreApplicant,
  type FactorRow,
  type ScoreLine,
} from "./scorecard";

/**
 * The automated credit decision (mechanics 3a–3d) as a pure function: the same inputs and rule
 * set always give the same result, so a stored decision can be replayed. No I/O here.
 */

export const DECISION_SOURCES = ["bureau", "kycAml", "coreCustomer"] as const;
export type DecisionSource = (typeof DECISION_SOURCES)[number];

const UNAVAILABLE_CODE: Record<DecisionSource, string> = {
  bureau: "REF_BUREAU_UNAVAILABLE",
  kycAml: "REF_KYC_UNAVAILABLE",
  coreCustomer: "REF_CORE_UNAVAILABLE",
};

type Range = { minScore: number | null; maxScore: number | null };

/** A published rule set plus the product version terms the decision needs. */
export type DecisionRuleSet = {
  id: string;
  version: number;
  base: number;
  min: number;
  max: number;
  rules: {
    code: string;
    type: "knockout" | "referral";
    order: number;
    kind: string;
    parameters: Record<string, unknown>;
  }[];
  factors: FactorRow[];
  bands: ({ outcome: "decline" | "refer" | "autoApprove" } & Range)[];
  grades: ({ grade: string } & Range)[];
  /** Product version: monthly add-on rate in percent per grade, e.g. { A: "1.20" }. */
  rates: Partial<Record<string, string>>;
  /** Product version: above this amount an auto-approve is referred. Decimal string. */
  autoApproveMaxAmount: string;
};

/** Everything the decision reads. Stored with the decision so it can be replayed. */
export type DecisionInputs = {
  applicationDate: string;
  application: { amount: string; tenorMonths: number; monthlyIncome: string };
  ageYears: number;
  /** Full years as a customer on the application date (0 when not a customer or unknown). */
  yearsAsCustomer: number;
  bureau: BureauReport | null;
  kycAml: KycAmlResult | null;
  /** Null when the applicant is not a customer, or when core banking was unavailable. */
  customer: CustomerProfile | null;
  /** Highest product rate, used for the debt-to-income check (conservative). */
  dtiRate: string;
  newMonthlyPayment: string;
  /** Null when the bureau (existing debts) was unavailable. */
  dtiPercent: string | null;
  autoApproveMaxAmount: string;
  unavailable: DecisionSource[];
};

export type RuleResult = {
  code: string;
  type: "knockout" | "referral";
  kind: string;
  result: "passed" | "failed" | "not_evaluated";
  /** What the rule looked at, for the case view, e.g. "36 years" or "20.19%". */
  value: string | null;
};

export type Decision = {
  outcome: "approved" | "referred" | "declined";
  score: number | null;
  grade: string | null;
  band: "decline" | "refer" | "autoApprove" | null;
  rate: string | null;
  monthlyPayment: string | null;
  reasonCodes: string[];
  unavailable: DecisionSource[];
  ruleResults: RuleResult[];
  scoreLines: ScoreLine[];
};

type Check = { result: RuleResult["result"]; value: string | null };
const notEvaluated: Check = { result: "not_evaluated", value: null };
const check = (failed: boolean, value: string): Check => ({
  result: failed ? "failed" : "passed",
  value,
});
const int = (v: unknown) => Number(v);

/** Evaluates one rule by its kind with its stored parameters. A new kind needs code here. */
function evaluate(rule: DecisionRuleSet["rules"][number], i: DecisionInputs): Check {
  const p = rule.parameters;
  switch (rule.kind) {
    case "age":
      return check(i.ageYears < int(p.minAge) || i.ageYears > int(p.maxAge), `${i.ageYears} years`);
    case "sanctions":
      return i.kycAml
        ? check(i.kycAml.watchlistHit, i.kycAml.watchlistHit ? "watchlist hit" : "no hit")
        : notEvaluated;
    case "default":
      return i.bureau
        ? check(i.bureau.defaultsLast12Months > 0, `${i.bureau.defaultsLast12Months} defaults`)
        : notEvaluated;
    case "dti":
      return i.dtiPercent === null
        ? notEvaluated
        : check(new Decimal(i.dtiPercent).gt(p.maxPercent as string), `${i.dtiPercent}%`);
    case "thinFile":
      return i.bureau
        ? check(
            i.bureau.historyMonths < int(p.minHistoryMonths),
            `${i.bureau.historyMonths} months`,
          )
        : notEvaluated;
    case "autoLimit":
      return check(
        new Decimal(i.application.amount).gt(i.autoApproveMaxAmount),
        `${i.application.amount} of ${i.autoApproveMaxAmount}`,
      );
    case "identity":
      return i.kycAml
        ? check(!i.kycAml.identityVerified, i.kycAml.identityVerified ? "verified" : "not verified")
        : notEvaluated;
    default:
      throw new Error(`Unknown rule kind: ${rule.kind}`);
  }
}

/**
 * Knockouts in run order (any failure declines); then any unavailable source refers for manual
 * review with no score; then score and band (below the refer band declines, the refer band adds
 * REF_GREY_ZONE); then the referral rules (each failure adds its code). No codes: approved.
 */
export function decide(inputs: DecisionInputs, ruleSet: DecisionRuleSet): Decision {
  const ordered = [...ruleSet.rules].sort((a, b) => a.order - b.order);
  const results = new Map<string, RuleResult>();
  const record = (rule: (typeof ordered)[number], c: Check) =>
    results.set(rule.code, {
      code: rule.code,
      type: rule.type,
      kind: rule.kind,
      result: c.result,
      value: c.value,
    });
  const ruleResults = () =>
    ordered.map(
      (r) =>
        results.get(r.code) ?? {
          code: r.code,
          type: r.type,
          kind: r.kind,
          result: "not_evaluated" as const,
          value: null,
        },
    );
  const base = {
    unavailable: [...inputs.unavailable],
    rate: null,
    monthlyPayment: null,
  };

  for (const rule of ordered.filter((r) => r.type === "knockout"))
    record(rule, evaluate(rule, inputs));
  const knockedOut = ordered.filter(
    (r) => r.type === "knockout" && results.get(r.code)?.result === "failed",
  );
  if (knockedOut.length)
    return {
      ...base,
      outcome: "declined",
      score: null,
      grade: null,
      band: null,
      reasonCodes: knockedOut.map((r) => r.code),
      ruleResults: ruleResults(),
      scoreLines: [],
    };

  if (inputs.unavailable.length)
    return {
      ...base,
      outcome: "referred",
      score: null,
      grade: null,
      band: null,
      reasonCodes: DECISION_SOURCES.filter((s) => inputs.unavailable.includes(s)).map(
        (s) => UNAVAILABLE_CODE[s],
      ),
      ruleResults: ruleResults(),
      scoreLines: [],
    };

  // All sources answered from here on.
  const bureau = inputs.bureau as BureauReport;
  const { score, lines } = scoreApplicant(
    { base: ruleSet.base, min: ruleSet.min, max: ruleSet.max, factors: ruleSet.factors },
    {
      yearsAsCustomer: inputs.yearsAsCustomer,
      bureauFile: bureau.file,
      dtiPercent: inputs.dtiPercent as string,
      salaryMonthsLast6: inputs.customer?.salaryMonthsLast6 ?? 0,
      missedPaymentsLast12Months: bureau.missedPaymentsLast12Months,
    },
  );
  const grade = gradeFor(score, ruleSet.grades);
  const band = bandFor(score, ruleSet.bands) as Decision["band"];
  const scored = { ...base, score, grade, band, scoreLines: lines };

  if (band === "decline")
    return {
      ...scored,
      outcome: "declined",
      reasonCodes: ["SC_LOW_SCORE"],
      ruleResults: ruleResults(),
    };

  const codes = band === "refer" ? ["REF_GREY_ZONE"] : [];
  for (const rule of ordered.filter((r) => r.type === "referral")) {
    const c = evaluate(rule, inputs);
    record(rule, c);
    if (c.result === "failed") codes.push(rule.code);
  }
  if (codes.length)
    return { ...scored, outcome: "referred", reasonCodes: codes, ruleResults: ruleResults() };

  const rate = grade ? ruleSet.rates[grade] : undefined;
  if (!rate) throw new Error(`The product has no rate for grade ${grade ?? "none"}.`);
  return {
    ...scored,
    outcome: "approved",
    rate,
    monthlyPayment: addOnMonthlyPayment(
      inputs.application.amount,
      rate,
      inputs.application.tenorMonths,
    ),
    reasonCodes: [],
    ruleResults: ruleResults(),
  };
}

/** The highest rate across grades (the debt-to-income check uses it, to stay conservative). */
export function highestRate(rates: Partial<Record<string, string>>): string {
  const values = Object.values(rates).filter((r): r is string => typeof r === "string");
  if (!values.length) throw new Error("The product has no rates.");
  return values.reduce((max, r) => (new Decimal(r).gt(max) ? r : max));
}

/** Builds the stored inputs from the application and what each source returned. */
export function buildInputs(args: {
  applicationDate: string;
  dateOfBirth: string;
  application: DecisionInputs["application"];
  bureau: BureauReport | null;
  kycAml: KycAmlResult | null;
  customer: CustomerProfile | null;
  unavailable: DecisionSource[];
  rates: DecisionRuleSet["rates"];
  autoApproveMaxAmount: string;
}): DecisionInputs {
  const dtiRate = highestRate(args.rates);
  const newMonthlyPayment = addOnMonthlyPayment(
    args.application.amount,
    dtiRate,
    args.application.tenorMonths,
  );
  return {
    applicationDate: args.applicationDate,
    application: args.application,
    ageYears: fullYearsBetween(args.dateOfBirth, args.applicationDate),
    yearsAsCustomer: fullYearsBetween(args.customer?.customerSince ?? null, args.applicationDate),
    bureau: args.bureau,
    kycAml: args.kycAml,
    customer: args.customer,
    dtiRate,
    newMonthlyPayment,
    dtiPercent: args.bureau
      ? debtToIncomePercent(
          args.bureau.monthlyDebts,
          newMonthlyPayment,
          args.application.monthlyIncome,
        )
      : null,
    autoApproveMaxAmount: args.autoApproveMaxAmount,
    unavailable: args.unavailable,
  };
}

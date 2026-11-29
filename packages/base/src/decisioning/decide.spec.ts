import { describe, expect, it } from "@jest/globals";
import type { BureauReport, CustomerProfile, KycAmlResult } from "@whitebank/contracts";

import { PERSONAL_LOAN_RATES } from "../products/seed";
import {
  buildInputs,
  decide,
  highestRate,
  type DecisionRuleSet,
  type DecisionSource,
} from "./decide";
import { RULE_SET_V1 } from "./seed";

/** Rule set v1 and the Personal loan v6 terms, as the loader returns them. */
const ruleSet: DecisionRuleSet = {
  id: "rs-v1",
  version: 1,
  base: RULE_SET_V1.base,
  min: RULE_SET_V1.min,
  max: RULE_SET_V1.max,
  rules: RULE_SET_V1.rules.map((r) => ({
    code: r.code,
    type: r.type,
    order: r.order,
    kind: r.kind,
    parameters: r.parameters,
  })),
  factors: RULE_SET_V1.factors.map(([factor, , , , condition, points, perYear]) => ({
    factor,
    condition,
    points,
    perYear,
  })),
  bands: RULE_SET_V1.bands.map(([outcome, minScore, maxScore]) => ({
    outcome,
    minScore,
    maxScore,
  })),
  grades: RULE_SET_V1.grades.map(([grade, minScore, maxScore]) => ({ grade, minScore, maxScore })),
  rates: { ...PERSONAL_LOAN_RATES },
  autoApproveMaxAmount: "300000.00",
};

const fullFile: BureauReport = {
  file: "full",
  historyMonths: 96,
  monthlyDebts: "6500.00",
  defaultsLast12Months: 0,
  missedPaymentsLast12Months: 0,
};
const clean: KycAmlResult = { identityVerified: true, watchlistHit: false };
const mariaProfile: CustomerProfile = {
  customerSince: "2020-03-15",
  salaryMonthsLast6: 6,
  monthlySalary: "78000.00",
};

/** Maria's F1 application on 28 Nov 2026, with any part overridden. */
function inputs(over: Partial<Parameters<typeof buildInputs>[0]> = {}) {
  return buildInputs({
    applicationDate: "2026-11-28",
    dateOfBirth: "1990-05-12",
    application: { amount: "150000.00", tenorMonths: 24, monthlyIncome: "78000.00" },
    bureau: fullFile,
    kycAml: clean,
    customer: mariaProfile,
    unavailable: [],
    rates: ruleSet.rates,
    autoApproveMaxAmount: ruleSet.autoApproveMaxAmount,
    ...over,
  });
}

/** Marks sources unavailable the way the service does: no data, listed as unavailable. */
function down(...sources: DecisionSource[]) {
  return {
    unavailable: sources,
    ...(sources.includes("bureau") ? { bureau: null } : {}),
    ...(sources.includes("kycAml") ? { kycAml: null } : {}),
    ...(sources.includes("coreCustomer") ? { customer: null } : {}),
  };
}

const resultOf = (d: ReturnType<typeof decide>, code: string) =>
  d.ruleResults.find((r) => r.code === code)?.result;

describe("decide (rule set v1)", () => {
  it("F1: approves Maria with 746, grade A, 1.20% and ₱8,050.00 a month", () => {
    const i = inputs();
    expect(i).toMatchObject({ ageYears: 36, yearsAsCustomer: 6, dtiPercent: "20.19" });
    const d = decide(i, ruleSet);
    expect(d).toMatchObject({
      outcome: "approved",
      score: 746,
      grade: "A",
      band: "autoApprove",
      rate: "1.20",
      monthlyPayment: "8050.00",
      reasonCodes: [],
    });
    expect(d.ruleResults.every((r) => r.result === "passed")).toBe(true);
  });

  it("F2: refers Joel with 610, grade C, grey zone and thin file", () => {
    const d = decide(
      inputs({
        dateOfBirth: "1996-02-20",
        application: { amount: "200000.00", tenorMonths: 36, monthlyIncome: "60000.00" },
        bureau: { ...fullFile, file: "thin", historyMonths: 7, monthlyDebts: "2000.00" },
        customer: null,
      }),
      ruleSet,
    );
    expect(d).toMatchObject({
      outcome: "referred",
      score: 610,
      grade: "C",
      reasonCodes: ["REF_GREY_ZONE", "REF_THIN_FILE"],
      rate: null,
    });
  });

  it("declines Rosa on the sanctions knockout, with no score", () => {
    const d = decide(inputs({ kycAml: { identityVerified: true, watchlistHit: true } }), ruleSet);
    expect(d).toMatchObject({ outcome: "declined", reasonCodes: ["KO_SANCTIONS"], score: null });
    expect(d.scoreLines).toEqual([]);
    expect(resultOf(d, "REF_DTI_ABOVE_CAP")).toBe("not_evaluated");
  });

  it("declines on age before any score", () => {
    const d = decide(inputs({ dateOfBirth: "2007-01-01" }), ruleSet);
    expect(d).toMatchObject({ outcome: "declined", reasonCodes: ["KO_AGE"], score: null });
  });

  it("declines a score below 600 with SC_LOW_SCORE", () => {
    const d = decide(
      inputs({
        bureau: { ...fullFile, file: "none", historyMonths: 0, missedPaymentsLast12Months: 1 },
        customer: null,
        application: { amount: "150000.00", tenorMonths: 24, monthlyIncome: "20000.00" },
      }),
      ruleSet,
    );
    expect(d.score).toBeLessThan(600);
    expect(d).toMatchObject({ outcome: "declined", reasonCodes: ["SC_LOW_SCORE"] });
  });

  it("refers when debt-to-income is above 40%", () => {
    // 560 + 66 + 45 + 0 (DTI 41.56%, the 35–45% bucket) + 30 = 701: auto-approve band.
    const d = decide(
      inputs({ application: { amount: "150000.00", tenorMonths: 24, monthlyIncome: "37900.00" } }),
      ruleSet,
    );
    expect(d.band).toBe("autoApprove");
    expect(d).toMatchObject({ outcome: "referred", reasonCodes: ["REF_DTI_ABOVE_CAP"] });
  });

  it("refers an amount above the ₱300,000 auto-approve limit", () => {
    const d = decide(
      inputs({ application: { amount: "350000.00", tenorMonths: 36, monthlyIncome: "150000.00" } }),
      ruleSet,
    );
    expect(d).toMatchObject({
      outcome: "referred",
      score: 746,
      reasonCodes: ["REF_AMOUNT_ABOVE_AUTO"],
    });
  });

  it("refers for manual review when the bureau is unavailable, with no score", () => {
    const d = decide(inputs(down("bureau")), ruleSet);
    expect(d).toMatchObject({
      outcome: "referred",
      reasonCodes: ["REF_BUREAU_UNAVAILABLE"],
      score: null,
      unavailable: ["bureau"],
    });
    expect(resultOf(d, "KO_DEFAULT")).toBe("not_evaluated");
  });

  it("refers when KYC and AML is unavailable, listing each unavailable source", () => {
    const d = decide(inputs(down("kycAml", "coreCustomer")), ruleSet);
    expect(d).toMatchObject({
      outcome: "referred",
      reasonCodes: ["REF_KYC_UNAVAILABLE", "REF_CORE_UNAVAILABLE"],
    });
  });

  it("still declines a known sanctions hit while the bureau is down, without the outage code", () => {
    const d = decide(
      inputs({ ...down("bureau"), kycAml: { identityVerified: true, watchlistHit: true } }),
      ruleSet,
    );
    expect(d).toMatchObject({
      outcome: "declined",
      reasonCodes: ["KO_SANCTIONS"],
      unavailable: ["bureau"],
    });
  });

  it("refers an unverified identity", () => {
    const d = decide(inputs({ kycAml: { identityVerified: false, watchlistHit: false } }), ruleSet);
    expect(d).toMatchObject({ outcome: "referred", reasonCodes: ["REF_IDENTITY"] });
  });

  it("gives the same result when the stored inputs are decided again", () => {
    const stored = JSON.parse(JSON.stringify(inputs())) as ReturnType<typeof inputs>;
    expect(decide(stored, ruleSet)).toEqual(decide(inputs(), ruleSet));
  });

  it("uses the highest product rate for the debt-to-income check", () => {
    expect(highestRate(ruleSet.rates)).toBe("2.00");
    expect(inputs().newMonthlyPayment).toBe("9250.00");
  });
});

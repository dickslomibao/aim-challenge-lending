import { describe, expect, it } from "@jest/globals";

import {
  addOnMonthlyPayment,
  bandFor,
  debtToIncomePercent,
  fullYearsBetween,
  gradeFor,
  scoreApplicant,
  type FactorRow,
} from "./scorecard";
import { RULE_SET_V1 } from "./seed";

const factors: FactorRow[] = RULE_SET_V1.factors.map(
  ([factor, , , , condition, points, perYear]) => ({
    factor,
    condition,
    points,
    perYear,
  }),
);
const card = { base: RULE_SET_V1.base, min: RULE_SET_V1.min, max: RULE_SET_V1.max, factors };
const bands = RULE_SET_V1.bands.map(([outcome, minScore, maxScore]) => ({
  outcome,
  minScore,
  maxScore,
}));
const grades = RULE_SET_V1.grades.map(([grade, minScore, maxScore]) => ({
  grade,
  minScore,
  maxScore,
}));

describe("scorecard (rule set v1)", () => {
  it("scores Maria Santos 746: grade A, auto-approve (F1)", () => {
    const payment = addOnMonthlyPayment("150000.00", "2.00", 24); // grade E rate, as designed
    expect(payment).toBe("9250.00");
    const dti = debtToIncomePercent("6500.00", payment, "78000.00");
    expect(dti).toBe("20.19");
    const { score, lines } = scoreApplicant(card, {
      yearsAsCustomer: fullYearsBetween("2020-03-15", "2026-11-28"),
      bureauFile: "full",
      dtiPercent: dti,
      salaryMonthsLast6: 6,
      missedPaymentsLast12Months: 0,
    });
    expect(lines).toEqual([
      { factor: "years", points: 66 },
      { factor: "bureauFile", points: 45 },
      { factor: "dti", points: 45 },
      { factor: "salaryInflows", points: 30 },
      { factor: "missedPayment", points: 0 },
    ]);
    expect(score).toBe(746);
    expect(gradeFor(score, grades)).toBe("A");
    expect(bandFor(score, bands)).toBe("autoApprove");
  });

  it("scores Joel Reyes 610: grade C, refer (F2)", () => {
    const payment = addOnMonthlyPayment("200000.00", "2.00", 36);
    expect(payment).toBe("9555.56");
    const dti = debtToIncomePercent("2000.00", payment, "60000.00");
    expect(dti).toBe("19.26");
    const { score } = scoreApplicant(card, {
      yearsAsCustomer: fullYearsBetween(null, "2026-11-28"),
      bureauFile: "thin",
      dtiPercent: dti,
      salaryMonthsLast6: 0,
      missedPaymentsLast12Months: 0,
    });
    expect(score).toBe(610);
    expect(gradeFor(score, grades)).toBe("C");
    expect(bandFor(score, bands)).toBe("refer");
  });

  it("uses the DTI buckets at their edges and the -35 floor bucket", () => {
    const at = (dtiPercent: string) =>
      scoreApplicant(card, {
        yearsAsCustomer: 0,
        bureauFile: "none",
        dtiPercent,
        salaryMonthsLast6: 0,
        missedPaymentsLast12Months: 0,
      }).lines.find((l) => l.factor === "dti")?.points;
    expect(at("24.99")).toBe(45);
    expect(at("25.00")).toBe(25);
    expect(at("44.99")).toBe(0);
    expect(at("45.00")).toBe(-35);
  });

  it("caps years at 8, subtracts a missed payment and keeps the score in range", () => {
    const { score, lines } = scoreApplicant(card, {
      yearsAsCustomer: 20,
      bureauFile: "full",
      dtiPercent: "10.00",
      salaryMonthsLast6: 6,
      missedPaymentsLast12Months: 1,
    });
    expect(lines.find((l) => l.factor === "years")?.points).toBe(88);
    expect(lines.find((l) => l.factor === "missedPayment")?.points).toBe(-40);
    expect(score).toBe(560 + 88 + 45 + 45 + 30 - 40);
    const low = scoreApplicant(card, {
      yearsAsCustomer: 0,
      bureauFile: "none",
      dtiPercent: "90.00",
      salaryMonthsLast6: 0,
      missedPaymentsLast12Months: 3,
    });
    expect(low.score).toBe(475);
  });

  it("counts full years only", () => {
    expect(fullYearsBetween("2020-03-15", "2026-03-14")).toBe(5);
    expect(fullYearsBetween("2020-03-15", "2026-03-15")).toBe(6);
  });

  it("covers the scale with bands and grades, without gaps", () => {
    for (let s = RULE_SET_V1.min; s <= RULE_SET_V1.max; s++) {
      expect(bandFor(s, bands)).not.toBeNull();
      expect(gradeFor(s, grades)).not.toBeNull();
    }
  });
});

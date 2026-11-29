import { describe, expect, it } from "vitest";

import { makeApplicationFormSchema } from "./schema";

const limits = {
  minAmount: "20000.00",
  maxAmount: "500000.00",
  minTenorMonths: 6,
  maxTenorMonths: 36,
};
const valid = {
  applicantId: "50000000-0000-4000-8000-000000000001",
  productCode: "PL",
  amount: "150000",
  tenorMonths: "24",
  purpose: "Home improvement",
  monthlyIncome: "78000",
  consents: { creditCheck: true, dataProcessing: true, terms: true },
};
const issues = (input: unknown) => {
  const result = makeApplicationFormSchema(limits).safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => [i.path.join("."), i.message]);
};

describe("application form schema", () => {
  it("accepts a valid application and turns the tenor into a number", () => {
    const result = makeApplicationFormSchema(limits).parse(valid);
    expect(result.tenorMonths).toBe(24);
    expect(result.amount).toBe("150000");
  });

  it("checks amount and tenor against the product limits, edges included", () => {
    expect(issues({ ...valid, amount: "20000", tenorMonths: "6" })).toEqual([]);
    expect(issues({ ...valid, amount: "500000", tenorMonths: "36" })).toEqual([]);
    expect(issues({ ...valid, amount: "600000", tenorMonths: "48" })).toEqual([
      ["amount", "amountOutOfRange"],
      ["tenorMonths", "tenorOutOfRange"],
    ]);
    expect(issues({ ...valid, tenorMonths: "12.5" })).toEqual([["tenorMonths", "tenorOutOfRange"]]);
  });

  it("names every missing field and consent", () => {
    expect(
      issues({
        ...valid,
        applicantId: "",
        amount: null,
        tenorMonths: "",
        purpose: " ",
        monthlyIncome: null,
        consents: { creditCheck: false, dataProcessing: true, terms: false },
      }),
    ).toEqual([
      ["applicantId", "required"],
      ["purpose", "required"],
      ["amount", "required"],
      ["tenorMonths", "required"],
      ["monthlyIncome", "required"],
      ["consents.creditCheck", "consentRequired"],
      ["consents.terms", "consentRequired"],
    ]);
  });

  it("refuses an income of zero", () => {
    expect(issues({ ...valid, monthlyIncome: "0" })).toEqual([
      ["monthlyIncome", "incomeNotPositive"],
    ]);
  });
});

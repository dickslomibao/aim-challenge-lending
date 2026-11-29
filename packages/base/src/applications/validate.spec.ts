import { describe, expect, it } from "@jest/globals";

import { checkLimits, checkShape } from "./validate";

const valid = {
  submitKey: "8b0c8a52-4c55-4a8f-9a59-0d3c8f2c1a11",
  applicantId: "50000000-0000-4000-8000-000000000001",
  productCode: "PL",
  amount: "150000",
  tenorMonths: 24,
  purpose: "  Home improvement ",
  monthlyIncome: "78000.00",
  consents: { creditCheck: true, dataProcessing: true, terms: true },
};
const limits = {
  minAmount: "20000.00",
  maxAmount: "500000.00",
  minTenorMonths: 6,
  maxTenorMonths: 36,
};

describe("checkShape", () => {
  it("accepts a complete request and normalises amounts and purpose", () => {
    const { errors, request } = checkShape(valid);
    expect(errors).toEqual([]);
    expect(request).toMatchObject({ amount: "150000.00", purpose: "Home improvement" });
  });

  it("names every missing field and consent", () => {
    const { errors } = checkShape({
      ...valid,
      monthlyIncome: undefined,
      consents: { creditCheck: true, dataProcessing: true },
    });
    expect(errors).toEqual([
      { field: "monthlyIncome", code: "required" },
      { field: "consents.terms", code: "consent_required" },
    ]);
  });

  it("rejects badly formed values with stable codes", () => {
    const { errors } = checkShape({
      ...valid,
      submitKey: "k",
      applicantId: "maria",
      amount: "150000.555",
      tenorMonths: 12.5,
      purpose: "x".repeat(121),
      monthlyIncome: "0",
    });
    expect(errors).toEqual([
      { field: "submitKey", code: "submit_key_invalid" },
      { field: "applicantId", code: "applicant_unknown" },
      { field: "amount", code: "amount_invalid" },
      { field: "tenorMonths", code: "tenor_invalid" },
      { field: "purpose", code: "purpose_too_long" },
      { field: "monthlyIncome", code: "income_not_positive" },
    ]);
  });

  it("treats a body that is not an object as empty", () => {
    expect(checkShape(null).errors.map((e) => e.code)).toContain("required");
  });
});

describe("checkLimits", () => {
  it("accepts the edges of the product limits", () => {
    expect(checkLimits({ amount: "20000.00", tenorMonths: 6 }, limits)).toEqual([]);
    expect(checkLimits({ amount: "500000.00", tenorMonths: 36 }, limits)).toEqual([]);
  });

  it("rejects amount and tenor outside the limits", () => {
    expect(checkLimits({ amount: "600000.00", tenorMonths: 48 }, limits)).toEqual([
      { field: "amount", code: "amount_out_of_range" },
      { field: "tenorMonths", code: "tenor_out_of_range" },
    ]);
    expect(checkLimits({ amount: "19999.99", tenorMonths: 5 }, limits)).toHaveLength(2);
  });
});

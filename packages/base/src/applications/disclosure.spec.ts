import { describe, expect, it } from "@jest/globals";

import { buildDisclosure, disclosureHash, sameTerms } from "./disclosure";

const maria = {
  amount: "150000.00",
  tenorMonths: 24,
  rate: "1.20",
  monthlyPayment: "8050.00",
  termsVersion: "v3.2",
};

describe("buildDisclosure", () => {
  it("F1: ₱8,050.00 a month, ₱193,200.00 repayable, ₱43,200.00 interest", () => {
    expect(buildDisclosure(maria)).toEqual({
      ...maria,
      totalRepayable: "193200.00",
      totalInterest: "43200.00",
    });
  });

  it("hashes the same terms the same way and different terms differently", () => {
    const d = buildDisclosure(maria);
    expect(disclosureHash(d)).toMatch(/^[0-9a-f]{64}$/);
    expect(sameTerms(d, buildDisclosure({ ...maria, amount: "150000" }))).toBe(true);
    expect(sameTerms(d, buildDisclosure({ ...maria, amount: "150001.00" }))).toBe(false);
  });
});

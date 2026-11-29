import { createHash } from "node:crypto";

import Decimal from "decimal.js";

/**
 * Disclosure statement for an approved offer (PRD LND-SS-002: total cost of credit before
 * signing). Built from the decision; the signed copy is stored as is. Money as decimal strings.
 */
export type Disclosure = {
  amount: string;
  tenorMonths: number;
  /** Monthly add-on rate, percent. */
  rate: string;
  monthlyPayment: string;
  totalRepayable: string;
  totalInterest: string;
  termsVersion: string;
};

export function buildDisclosure(terms: {
  amount: string;
  tenorMonths: number;
  rate: string;
  monthlyPayment: string;
  termsVersion: string;
}): Disclosure {
  const totalRepayable = new Decimal(terms.monthlyPayment).times(terms.tenorMonths);
  return {
    amount: new Decimal(terms.amount).toFixed(2),
    tenorMonths: terms.tenorMonths,
    rate: new Decimal(terms.rate).toFixed(2),
    monthlyPayment: new Decimal(terms.monthlyPayment).toFixed(2),
    totalRepayable: totalRepayable.toFixed(2),
    totalInterest: totalRepayable.minus(terms.amount).toFixed(2),
    termsVersion: terms.termsVersion,
  };
}

const FIELDS: (keyof Disclosure)[] = [
  "amount",
  "tenorMonths",
  "rate",
  "monthlyPayment",
  "totalRepayable",
  "totalInterest",
  "termsVersion",
];

/** SHA-256 of the disclosure in a fixed field order, so the same terms always hash the same. */
export function disclosureHash(d: Disclosure): string {
  return createHash("sha256")
    .update(JSON.stringify(FIELDS.map((f) => [f, d[f]])))
    .digest("hex");
}

/** True when two disclosures state the same terms. */
export const sameTerms = (a: Disclosure, b: Disclosure) => disclosureHash(a) === disclosureHash(b);

import type { ProblemFieldError } from "@whitebank/core";
import Decimal from "decimal.js";

/** A peso amount as a decimal string with at most two decimals (ADR-003 R5). */
const DECIMAL = /^\d{1,13}(\.\d{1,2})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PURPOSE_MAX = 120;

/** The request after its shape is checked. Amounts stay decimal strings. */
export type ApplicationRequest = {
  submitKey: string;
  applicantId: string;
  productCode: string;
  amount: string;
  tenorMonths: number;
  purpose: string;
  monthlyIncome: string;
  consents: { creditCheck: boolean; dataProcessing: boolean; terms: boolean };
};

/** The product version terms the limits come from. */
export type ProductLimits = {
  minAmount: string;
  maxAmount: string;
  minTenorMonths: number;
  maxTenorMonths: number;
};

const isBlank = (v: unknown) => v === undefined || v === null || v === "";
const asRecord = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * Checks the request's shape: every field present and well formed, all consents given. Returns
 * the field errors (stable codes, ADR-003 R1/R2) and the typed request when there are none of
 * the kind that stop the limit checks.
 */
export function checkShape(body: unknown): {
  errors: ProblemFieldError[];
  request: Partial<ApplicationRequest>;
} {
  const b = asRecord(body);
  const errors: ProblemFieldError[] = [];
  const request: Partial<ApplicationRequest> = {};
  const fail = (field: string, code: string) => errors.push({ field, code });

  if (isBlank(b.submitKey)) fail("submitKey", "required");
  else if (typeof b.submitKey !== "string" || !UUID.test(b.submitKey))
    fail("submitKey", "submit_key_invalid");
  else request.submitKey = b.submitKey.toLowerCase();

  if (isBlank(b.applicantId)) fail("applicantId", "required");
  else if (typeof b.applicantId !== "string" || !UUID.test(b.applicantId))
    fail("applicantId", "applicant_unknown");
  else request.applicantId = b.applicantId.toLowerCase();

  if (isBlank(b.productCode)) fail("productCode", "required");
  else if (typeof b.productCode !== "string") fail("productCode", "product_unknown");
  else request.productCode = b.productCode;

  if (isBlank(b.amount)) fail("amount", "required");
  else if (typeof b.amount !== "string" || !DECIMAL.test(b.amount))
    fail("amount", "amount_invalid");
  else request.amount = new Decimal(b.amount).toFixed(2);

  if (isBlank(b.tenorMonths)) fail("tenorMonths", "required");
  else if (typeof b.tenorMonths !== "number" || !Number.isInteger(b.tenorMonths))
    fail("tenorMonths", "tenor_invalid");
  else request.tenorMonths = b.tenorMonths;

  const purpose = typeof b.purpose === "string" ? b.purpose.trim() : b.purpose;
  if (isBlank(purpose)) fail("purpose", "required");
  else if (typeof purpose !== "string") fail("purpose", "purpose_invalid");
  else if (purpose.length > PURPOSE_MAX) fail("purpose", "purpose_too_long");
  else request.purpose = purpose;

  if (isBlank(b.monthlyIncome)) fail("monthlyIncome", "required");
  else if (typeof b.monthlyIncome !== "string" || !DECIMAL.test(b.monthlyIncome))
    fail("monthlyIncome", "income_invalid");
  else if (new Decimal(b.monthlyIncome).lte(0)) fail("monthlyIncome", "income_not_positive");
  else request.monthlyIncome = new Decimal(b.monthlyIncome).toFixed(2);

  const consents = asRecord(b.consents);
  for (const key of ["creditCheck", "dataProcessing", "terms"] as const)
    if (consents[key] !== true) fail(`consents.${key}`, "consent_required");
  if (!errors.some((e) => e.field.startsWith("consents.")))
    request.consents = { creditCheck: true, dataProcessing: true, terms: true };

  return { errors, request };
}

/** Amount and tenor against the product version's limits. */
export function checkLimits(
  request: Partial<Pick<ApplicationRequest, "amount" | "tenorMonths">>,
  limits: ProductLimits,
): ProblemFieldError[] {
  const errors: ProblemFieldError[] = [];
  if (request.amount !== undefined) {
    const amount = new Decimal(request.amount);
    if (amount.lt(limits.minAmount) || amount.gt(limits.maxAmount))
      errors.push({ field: "amount", code: "amount_out_of_range" });
  }
  if (
    request.tenorMonths !== undefined &&
    (request.tenorMonths < limits.minTenorMonths || request.tenorMonths > limits.maxTenorMonths)
  )
    errors.push({ field: "tenorMonths", code: "tenor_out_of_range" });
  return errors;
}

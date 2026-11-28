import Decimal from "decimal.js";

/**
 * Peso amounts stay decimal strings end to end (ADR-003 R5): "100000.50", never a float.
 * Comparisons use decimal.js; display formats the string itself.
 */
export const AMOUNT_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

/** What the user typed → a plain decimal string (no separators, at most 2 decimals), or null. */
export function parseAmountInput(raw: string): string | null {
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (cleaned === "") return null;
  const [whole = "", ...rest] = cleaned.split(".");
  if (rest.length === 0) return whole;
  return `${whole || "0"}.${rest.join("").slice(0, 2)}`;
}

/** A decimal string → input text with thousands separators, keeping the cents as typed. */
export function formatAmountInput(value: string | null): string {
  if (value === null) return "";
  const [whole, fraction] = value.split(".");
  const grouped = (whole ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** Valid amount within [min, max] pesos, compared exactly with decimal.js. */
export function isAmountInRange(
  value: string | null,
  min: Decimal.Value,
  max: Decimal.Value,
): boolean {
  if (value === null || !AMOUNT_PATTERN.test(value)) return false;
  const amount = new Decimal(value);
  return amount.gte(min) && amount.lte(max);
}

/** Orders decimal strings exactly (ascending). */
export function compareAmounts(a: string, b: string): number {
  return new Decimal(a).comparedTo(b);
}

/** True when the amount has centavos, e.g. "100000.50". */
export function hasCentavos(value: string): boolean {
  return !new Decimal(value).isInteger();
}

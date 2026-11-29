"use client";

import { useLocale } from "next-intl";

import { hasCentavos } from "./money";

/**
 * PHP amount for display: ₱1,000,000, or ₱100,000.50 when there are centavos. The decimal
 * string is formatted directly (Intl accepts numeric strings), so it never becomes a float.
 */
export function usePeso() {
  const locale = useLocale();
  return (amount: string) => {
    const cents = hasCentavos(amount) ? 2 : 0;
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: cents,
      maximumFractionDigits: cents,
    }).format(amount as Intl.StringNumericLiteral);
  };
}

/** PHP amount always with centavos (₱8,050.00), for tables where amounts must line up. */
export function usePesoCents() {
  const locale = useLocale();
  return (amount: string) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount as Intl.StringNumericLiteral);
}

/** The peso sign as the locale writes it (₱), for an amount field's add-on. */
export function usePesoSign() {
  const locale = useLocale();
  return (
    new Intl.NumberFormat(locale, { style: "currency", currency: "PHP" })
      .formatToParts(0)
      .find((part) => part.type === "currency")?.value ?? "PHP"
  );
}

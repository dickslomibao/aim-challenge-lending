"use client";

import { useLocale } from "next-intl";

import { hasCentavos } from "../money";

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

export function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

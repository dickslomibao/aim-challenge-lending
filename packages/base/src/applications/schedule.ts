import type { Instalment } from "@whitebank/contracts";
import Decimal from "decimal.js";

import type { Disclosure } from "./disclosure";

export type ScheduleTotals = { payment: string; principal: string; interest: string };

/** What the Repayment schedule tab shows: core's schedule, its totals and the check against the signed terms. */
export type ScheduleView = {
  accountNumber: string;
  /** When lending read it from core (ISO time). */
  readAt: string;
  instalments: Instalment[];
  totals: ScheduleTotals;
  reconciled: boolean;
};

const MONEY = /^-?\d{1,13}\.\d{2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** True when every instalment core sent has a whole number, a day and money as decimal strings. */
export function isWellFormed(instalments: unknown): instalments is Instalment[] {
  return (
    Array.isArray(instalments) &&
    instalments.every(
      (i: Partial<Record<keyof Instalment, unknown>>) =>
        Number.isInteger(i.number) &&
        typeof i.dueDate === "string" &&
        DAY.test(i.dueDate) &&
        (["payment", "principal", "interest", "balance"] as const).every(
          (k) => typeof i[k] === "string" && MONEY.test(i[k]),
        ),
    )
  );
}

export function totalsOf(instalments: Instalment[]): ScheduleTotals {
  const sum = (field: "payment" | "principal" | "interest") =>
    instalments.reduce((t, i) => t.plus(i[field]), new Decimal(0)).toFixed(2);
  return { payment: sum("payment"), principal: sum("principal"), interest: sum("interest") };
}

/**
 * True when core's schedule matches the signed terms (spec "Reconciled with the signed terms"):
 * one instalment per month numbered 1..n with increasing due dates, every payment equal to the
 * signed monthly payment and to principal + interest, and the totals equal to the signed total
 * repayable, the loan amount and the signed total interest.
 */
export function reconcile(instalments: Instalment[], signed: Disclosure): boolean {
  if (instalments.length !== signed.tenorMonths) return false;
  const eq = (a: string, b: string) => new Decimal(a).eq(b);
  const rowsOk = instalments.every(
    (row, i) =>
      row.number === i + 1 &&
      (i === 0 || row.dueDate > instalments[i - 1].dueDate) &&
      eq(row.payment, signed.monthlyPayment) &&
      new Decimal(row.principal).plus(row.interest).eq(row.payment),
  );
  const totals = totalsOf(instalments);
  return (
    rowsOk &&
    eq(totals.payment, signed.totalRepayable) &&
    eq(totals.principal, signed.amount) &&
    eq(totals.interest, signed.totalInterest)
  );
}

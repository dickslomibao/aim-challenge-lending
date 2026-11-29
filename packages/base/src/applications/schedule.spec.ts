import { describe, expect, it } from "@jest/globals";
import type { Instalment } from "@whitebank/contracts";

import { buildDisclosure } from "./disclosure";
import { isWellFormed, reconcile, totalsOf } from "./schedule";

/** An add-on schedule like core's: equal payments, rounding in the last instalment, monthly dues. */
function schedule(amount: number, n: number, payment: string): Instalment[] {
  const even = Math.round((amount / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const principal = i < n - 1 ? even : Math.round((amount - even * (n - 1)) * 100) / 100;
    const year = 2027 + Math.floor(i / 12);
    const month = String(1 + (i % 12)).padStart(2, "0");
    return {
      number: i + 1,
      dueDate: `${year}-${month}-15`,
      payment,
      principal: principal.toFixed(2),
      interest: (Number(payment) - principal).toFixed(2),
      balance: "0.00",
    };
  });
}
const maria = buildDisclosure({
  amount: "150000.00",
  tenorMonths: 24,
  rate: "1.20",
  monthlyPayment: "8050.00",
  termsVersion: "v3.2",
});
const joel = buildDisclosure({
  amount: "120000.00",
  tenorMonths: 36,
  rate: "1.60",
  monthlyPayment: "5253.33",
  termsVersion: "v3.2",
});

describe("reconcile", () => {
  it("accepts Maria's and Joel's schedules against their signed terms", () => {
    expect(reconcile(schedule(150000, 24, "8050.00"), maria)).toBe(true);
    const joelRows = schedule(120000, 36, "5253.33");
    expect(joelRows[35]).toMatchObject({ principal: "3333.45", interest: "1919.88" });
    expect(totalsOf(joelRows)).toEqual({
      payment: "189119.88",
      principal: "120000.00",
      interest: "69119.88",
    });
    expect(reconcile(joelRows, joel)).toBe(true);
  });

  it("rejects a schedule that does not add up", () => {
    const ok = schedule(150000, 24, "8050.00");
    // One instalment too few.
    expect(reconcile(ok.slice(1), maria)).toBe(false);
    // One payment differs from the signed monthly payment.
    expect(
      reconcile(
        ok.map((r, i) => (i === 3 ? { ...r, payment: "8051.00", interest: "1801.00" } : r)),
        maria,
      ),
    ).toBe(false);
    // Principal moved into interest: payments still equal, totals wrong.
    expect(
      reconcile(
        ok.map((r, i) => (i === 0 ? { ...r, principal: "6249.00", interest: "1801.00" } : r)),
        maria,
      ),
    ).toBe(false);
    // Payment is not principal + interest.
    expect(
      reconcile(
        ok.map((r, i) => (i === 0 ? { ...r, interest: "1900.00" } : r)),
        maria,
      ),
    ).toBe(false);
    // Out of order.
    expect(reconcile([ok[1], ok[0], ...ok.slice(2)], maria)).toBe(false);
  });
});

describe("isWellFormed", () => {
  it("accepts core's instalments and rejects anything else", () => {
    const ok = schedule(150000, 24, "8050.00");
    expect(isWellFormed(ok)).toBe(true);
    expect(isWellFormed(null)).toBe(false);
    expect(isWellFormed([{ ...ok[0], payment: 8050 }])).toBe(false);
    expect(isWellFormed([{ ...ok[0], payment: "8,050.00" }])).toBe(false);
    expect(isWellFormed([{ ...ok[0], dueDate: "28/12/2026" }])).toBe(false);
    expect(isWellFormed([{ ...ok[0], number: 1.5 }])).toBe(false);
  });
});

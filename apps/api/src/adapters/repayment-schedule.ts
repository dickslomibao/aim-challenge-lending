import type { Instalment } from '@whitebank/contracts';
import Decimal from 'decimal.js';

/** The terms core booked: decimal strings, the monthly payment as signed. */
export type BookedTerms = {
  amount: string;
  tenorMonths: number;
  monthlyPayment: string;
  /** YYYY-MM-DD */
  valueDate: string;
};

/** valueDate + n months, on the same day, or that month's last day when the day doesn't exist. */
export function addMonths(valueDate: string, months: number): string {
  const [y, m, d] = valueDate.split('-').map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

/**
 * SIMULATED core's add-on schedule (Personal loan: "Add-on, equal instalments"). Every payment is
 * the booked monthly payment; principal is amount ÷ tenor in centavos, and the last instalment
 * takes what is left, so principal adds up to the amount and interest to payment × n − amount.
 */
export function buildAddOnSchedule(terms: BookedTerms): Instalment[] {
  const amount = new Decimal(terms.amount);
  const payment = new Decimal(terms.monthlyPayment);
  const n = terms.tenorMonths;
  const even = amount.div(n).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const rows: Instalment[] = [];
  let paid = new Decimal(0);
  for (let i = 1; i <= n; i++) {
    const principal = i < n ? even : amount.minus(paid);
    paid = paid.plus(principal);
    rows.push({
      number: i,
      dueDate: addMonths(terms.valueDate, i),
      payment: payment.toFixed(2),
      principal: principal.toFixed(2),
      interest: payment.minus(principal).toFixed(2),
      balance: amount.minus(paid).toFixed(2),
    });
  }
  return rows;
}

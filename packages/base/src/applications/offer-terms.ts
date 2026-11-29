import { buildDisclosure, type Disclosure } from "./disclosure";

/**
 * The offered terms of an application, in one place (design 6): the approved recommendation's
 * amount, tenor, rate and monthly repayment when an approver approved an approve or counter-offer
 * recommendation, otherwise the decision's terms (auto-approval). Joins expect the application as
 * `a` and its decision as `d`; the requested amount and tenor on `applications` never change.
 */
export const OFFER_JOIN = `
  LEFT JOIN recommendations ro ON ro.application_id = a.id
        AND ro.decision = 'approved' AND ro.outcome <> 'decline'`;

export const OFFER_COLUMNS = `
  COALESCE(ro.amount, a.amount)::text AS offer_amount,
  COALESCE(ro.tenor_months, a.tenor_months) AS offer_tenor_months,
  COALESCE(ro.rate, d.rate)::text AS offer_rate,
  COALESCE(ro.monthly_payment, d.monthly_payment)::text AS offer_monthly_payment`;

export type OfferRow = {
  offer_amount: string;
  offer_tenor_months: number;
  offer_rate: string | null;
  offer_monthly_payment: string | null;
};

/** The disclosure for the offered terms, or null when there is no priced offer (not approved). */
export function offeredDisclosure(row: OfferRow, termsVersion: string): Disclosure | null {
  if (!row.offer_rate || !row.offer_monthly_payment) return null;
  return buildDisclosure({
    amount: row.offer_amount,
    tenorMonths: row.offer_tenor_months,
    rate: row.offer_rate,
    monthlyPayment: row.offer_monthly_payment,
    termsVersion,
  });
}

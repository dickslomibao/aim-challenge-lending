/** UI shapes for the origination funnel (same as the API's OriginationFunnel). */
export type FunnelProductRow = {
  code: string;
  name: string;
  submitted: number;
  approved: number;
  approvalRate: number | null;
  booked: number;
  bookedValue: string;
};

export type OriginationFunnel = {
  from: string;
  to: string;
  submitted: number;
  approved: number;
  booked: number;
  declined: number;
  inReview: number;
  approvalRate: number | null;
  bookingRate: number | null;
  bookedValue: string;
  paths: { auto: number; afterReview: number; straightThroughRate: number | null };
  value: { requested: string; approved: string; booked: string; counterOfferReduction: string };
  stalls: { stage: StallStage; count: number }[];
  /** Every day of the period: submitted that day, and of those how many are booked now. */
  daily: { day: string; submitted: number; booked: number }[];
  /** How the period's applications fared when a service was down. */
  outages: Outages;
  products: FunnelProductRow[];
};

export const STALL_STAGES = [
  "awaiting_review",
  "awaiting_approval",
  "not_signed",
  "not_booked",
  "booking_requested",
  "booking_failed",
] as const;
export type StallStage = (typeof STALL_STAGES)[number];

/** One application waiting on a stalled step (same as the API's StalledCase). */
export type StalledCase = {
  id: string;
  reference: string;
  applicant: string;
  amount: string;
  since: string;
  daysWaiting: number;
};

export type Period = { from: string; to: string };

export type Outages = {
  decided: number;
  referred: number;
  declined: number;
  bySource: { source: "bureau" | "kycAml" | "coreCustomer"; cases: number }[];
  booking: { failures: number; cases: number; recovered: number };
  signature: { failures: number; cases: number; recovered: number };
};

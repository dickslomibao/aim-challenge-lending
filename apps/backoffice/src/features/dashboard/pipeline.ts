import Decimal from "decimal.js";

import type { ApplicationStatus, ApplicationSummary } from "@/features/applications/types";

/**
 * Pipeline stages on the Dashboard (spec "Pipeline"): the statuses each gathers, its label tone
 * and its colour in the pipeline bar.
 */
export const pipelineStages = [
  {
    key: "inReview",
    statuses: ["referred", "recommended"],
    tone: "bg-warning-soft text-warning",
    bar: "bg-warning",
  },
  {
    key: "approved",
    statuses: ["approved"],
    tone: "bg-success-soft text-success",
    bar: "bg-success/60",
  },
  { key: "signed", statuses: ["signed"], tone: "bg-info-soft text-info", bar: "bg-info/60" },
  {
    key: "booking",
    statuses: ["booking_requested", "booking_failed"],
    tone: "bg-info-soft text-info",
    bar: "bg-info",
  },
  {
    key: "disbursed",
    statuses: ["booked"],
    tone: "bg-success-soft text-success",
    bar: "bg-success",
  },
  {
    key: "declined",
    statuses: ["declined"],
    tone: "bg-destructive/10 text-destructive",
    bar: "bg-destructive/70",
  },
] as const satisfies readonly {
  key: string;
  statuses: readonly ApplicationStatus[];
  tone: string;
  /** Solid colour of the stage's segment in the pipeline bar. */
  bar: string;
}[];

const manilaMonth = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "Asia/Manila",
  }).format(date);

/**
 * The applications submitted in one month (YYYY-MM, Manila): how many, the amount requested, and
 * where they are now (counts per stage, failed bookings).
 */
export function pipeline(applications: readonly ApplicationSummary[], month: string) {
  const thisMonth = applications.filter((a) => manilaMonth(new Date(a.createdAt)) === month);
  return {
    stages: pipelineStages.map((s) => ({
      ...s,
      count: thisMonth.filter((a) => (s.statuses as readonly string[]).includes(a.status)).length,
    })),
    failed: thisMonth.filter((a) => a.status === "booking_failed").length,
    monthCount: thisMonth.length,
    monthRequested: thisMonth.reduce((t, a) => t.plus(a.amount), new Decimal(0)).toFixed(2),
  };
}

const manilaDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(date);

/**
 * Every day of the period (YYYY-MM-DD, inclusive): applications submitted that day (Manila) and
 * how many of them are booked now. The same shape as the funnel's daily series.
 */
export function dailyFromList(
  applications: readonly ApplicationSummary[],
  { from, to }: { from: string; to: string },
): { day: string; submitted: number; booked: number }[] {
  const days: { day: string; submitted: number; booked: number }[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000)
    days.push({ day: new Date(t).toISOString().slice(0, 10), submitted: 0, booked: 0 });
  const index = new Map(days.map((d, i) => [d.day, i]));
  for (const a of applications) {
    const i = index.get(manilaDay(new Date(a.createdAt)));
    if (i === undefined) continue;
    days[i]!.submitted += 1;
    if (a.status === "booked") days[i]!.booked += 1;
  }
  return days;
}

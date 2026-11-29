import { describe, expect, it } from "vitest";

import type { ApplicationStatus, ApplicationSummary } from "@/features/applications/types";

import { dailyFromList, pipeline } from "./pipeline";

const app = (status: ApplicationStatus, amount: string, createdAt: string): ApplicationSummary => ({
  id: `${status}-${createdAt}`,
  reference: "APP-1",
  status,
  applicant: { id: "a", name: "A" },
  product: { code: "PL", name: "Personal loan" },
  amount,
  tenorMonths: 12,
  createdAt,
  booking: null,
  recommendation: null,
  approvedTerms: null,
});

describe("pipeline", () => {
  const list = [
    app("referred", "200000.00", "2026-11-30T01:00:00Z"),
    app("recommended", "100000.00", "2026-11-29T01:00:00Z"),
    app("booking_failed", "50000.00", "2026-11-10T01:00:00Z"),
    app("booked", "150000.00", "2026-10-31T17:00:00Z"), // 1 Nov 01:00 in Manila
    app("declined", "50000.00", "2026-10-20T01:00:00Z"),
  ];
  const result = pipeline(list, "2026-11");

  it("counts the month's applications by stage, gathering referred and awaiting approval as in review", () => {
    // October's declined case is outside November.
    expect(Object.fromEntries(result.stages.map((s) => [s.key, s.count]))).toEqual({
      inReview: 2,
      approved: 0,
      signed: 0,
      booking: 1,
      disbursed: 1,
      declined: 0,
    });
    expect(result.failed).toBe(1);
  });

  it("counts this month's submissions by the Manila calendar, with the amount requested", () => {
    expect(result.monthCount).toBe(4);
    expect(result.monthRequested).toBe("500000.00");
  });
});

describe("dailyFromList", () => {
  it("lists every day of the period with submissions by Manila day and how many are booked", () => {
    const list = [
      app("booked", "100000.00", "2026-11-29T20:00:00Z"), // 30 Nov 04:00 in Manila
      app("declined", "50000.00", "2026-11-30T02:00:00Z"),
      app("booked", "100000.00", "2026-10-01T02:00:00Z"), // outside the period
    ];
    const days = dailyFromList(list, { from: "2026-11-28", to: "2026-11-30" });
    expect(days).toEqual([
      { day: "2026-11-28", submitted: 0, booked: 0 },
      { day: "2026-11-29", submitted: 0, booked: 0 },
      { day: "2026-11-30", submitted: 2, booked: 1 },
    ]);
  });
});

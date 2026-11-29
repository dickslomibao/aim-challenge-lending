import { describe, expect, it } from "vitest";

import { defaultPeriod, funnelPath, reportsKeys, previousPeriod } from "./api";

describe("reports API helpers", () => {
  it("defaults to the last 30 days ending today in Manila", () => {
    // 29 Nov 2026, 01:00 in Manila is still 28 Nov in UTC.
    expect(defaultPeriod(new Date("2026-11-28T17:00:00Z"))).toEqual({
      from: "2026-10-31",
      to: "2026-11-29",
    });
  });

  it("builds the funnel path and key from the period", () => {
    const period = { from: "2026-11-01", to: "2026-11-15" };
    expect(funnelPath(period)).toBe("/reports/origination-funnel?from=2026-11-01&to=2026-11-15");
    expect(reportsKeys.funnel(period)).toEqual(["reports", "origination-funnel", period]);
  });
});

describe("previousPeriod", () => {
  it("is the same number of days just before the period", () => {
    expect(previousPeriod({ from: "2026-11-01", to: "2026-11-30" })).toEqual({
      from: "2026-10-02",
      to: "2026-10-31",
    });
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-01" })).toEqual({
      from: "2026-02-28",
      to: "2026-02-28",
    });
  });
});

import { describe, expect, it } from "vitest";

import { defaultPeriod, funnelPath, reportsKeys } from "./api";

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

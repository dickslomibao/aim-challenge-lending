import { describe, expect, it } from "vitest";

import { manilaToday, monthPeriod, recentMonths } from "./months";

describe("months", () => {
  it("takes today from the Manila calendar", () => {
    expect(manilaToday(new Date("2026-11-30T17:00:00Z"))).toBe("2026-12-01");
  });

  it("lists the current month and the ones before it, across a year boundary", () => {
    expect(recentMonths("2026-02-10", 4)).toEqual(["2026-02", "2026-01", "2025-12", "2025-11"]);
  });

  it("is a whole past month, or the current month up to today", () => {
    expect(monthPeriod("2026-10", "2026-11-30")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(monthPeriod("2026-02", "2026-11-30")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthPeriod("2026-11", "2026-11-15")).toEqual({ from: "2026-11-01", to: "2026-11-15" });
  });
});

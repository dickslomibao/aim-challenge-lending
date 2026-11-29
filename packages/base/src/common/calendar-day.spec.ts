import { describe, expect, it } from "@jest/globals";

import { daysBefore, isCalendarDay } from "./calendar-day";

describe("calendar days", () => {
  it("accepts real YYYY-MM-DD days, including 29 February in a leap year", () => {
    expect(isCalendarDay("2026-11-28")).toBe(true);
    expect(isCalendarDay("2028-02-29")).toBe(true);
  });

  it("rejects impossible days and other shapes", () => {
    for (const v of ["2026-02-30", "2026-13-01", "2026-00-10", "2027-02-29", "2026-1-5", "x"])
      expect(isCalendarDay(v)).toBe(false);
  });

  it("counts days back across month and year boundaries", () => {
    expect(daysBefore("2026-11-28", 29)).toBe("2026-10-30");
    expect(daysBefore("2026-03-01", 1)).toBe("2026-02-28");
    expect(daysBefore("2026-01-10", 29)).toBe("2025-12-12");
    expect(daysBefore("2026-11-28", 0)).toBe("2026-11-28");
  });
});

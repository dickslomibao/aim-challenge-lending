import { describe, expect, it } from "vitest";

import { dayPart } from "./greeting";

/** A UTC instant for a Manila wall-clock hour (Manila is UTC+8, no daylight saving). */
const manila = (hour: number) => new Date(Date.UTC(2026, 10, 30, hour - 8, 30));

describe("dayPart (Manila time)", () => {
  it("is morning from 05:00 to 11:59", () => {
    expect(dayPart(manila(5))).toBe("morning");
    expect(dayPart(manila(11))).toBe("morning");
  });
  it("is afternoon from 12:00 to 17:59", () => {
    expect(dayPart(manila(12))).toBe("afternoon");
    expect(dayPart(manila(17))).toBe("afternoon");
  });
  it("is evening from 18:00 to 04:59", () => {
    expect(dayPart(manila(18))).toBe("evening");
    expect(dayPart(manila(23))).toBe("evening");
    expect(dayPart(manila(4))).toBe("evening");
  });
});

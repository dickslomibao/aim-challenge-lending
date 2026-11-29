import { describe, expect, it, jest } from "@jest/globals";

import { fixedClock, manilaClock } from "./clock";

describe("clocks", () => {
  it("gives the Manila calendar day, which is ahead of UTC late in the evening", () => {
    jest.useFakeTimers({ now: new Date("2026-11-28T17:30:00Z") });
    try {
      expect(manilaClock.today()).toBe("2026-11-29");
    } finally {
      jest.useRealTimers();
    }
  });

  it("keeps a fixed day", () => {
    expect(fixedClock("2026-11-28").today()).toBe("2026-11-28");
  });
});

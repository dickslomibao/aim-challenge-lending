import { describe, expect, it } from "vitest";

import { hasNextSteps } from "./types";

describe("hasNextSteps", () => {
  it("is true only for readers who can act on a step", () => {
    expect(hasNextSteps(["application.view", "application.create"])).toBe(true);
    expect(hasNextSteps(["application.view", "booking.create"])).toBe(true);
    expect(hasNextSteps(["application.view", "booking.check"])).toBe(true);
    expect(hasNextSteps(["application.view", "application.approve"])).toBe(true);
    expect(hasNextSteps(["application.view", "terms.recommend"])).toBe(true);
    expect(hasNextSteps(["application.view", "referral.review", "reports.view"])).toBe(false);
    expect(hasNextSteps(["booking.check"])).toBe(false);
  });
});

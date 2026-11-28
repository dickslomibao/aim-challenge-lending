import { describe, expect, it } from "@jest/globals";

import { readAuthSecret } from "./auth-secret";

const strong = "a".repeat(64);

describe("readAuthSecret", () => {
  it("accepts a long random secret", () => {
    expect(readAuthSecret({ AUTH_SECRET: strong, NODE_ENV: "production" })).toBe(strong);
    expect(readAuthSecret({ AUTH_SECRET: strong })).toBe(strong);
  });

  it.each([
    "change-me-to-a-long-random-string",
    "change-me-to-the-same-random-string-in-both-apps",
    "dev-only-auth-secret-change-me",
    "short-secret",
  ])("refuses %s in every environment", (value) => {
    expect(() => readAuthSecret({ AUTH_SECRET: value })).toThrow(/placeholder or shorter/);
    expect(() => readAuthSecret({ AUTH_SECRET: value, NODE_ENV: "production" })).toThrow();
    expect(() => readAuthSecret({ AUTH_SECRET: value, NODE_ENV: "test" })).toThrow();
  });

  it("refuses a missing secret outside tests", () => {
    expect(() => readAuthSecret({})).toThrow(/not set/);
    expect(() => readAuthSecret({ NODE_ENV: "development" })).toThrow(/not set/);
  });

  it("falls back to a test-only secret for automated tests", () => {
    expect(readAuthSecret({ NODE_ENV: "test" }).length).toBeGreaterThanOrEqual(32);
  });
});

import { describe, expect, it } from "vitest";

import { defaultLocale, isLocale, locales } from "./config";

describe("i18n config", () => {
  it("defaults to English", () => {
    expect(defaultLocale).toBe("en");
    expect(locales).toContain(defaultLocale);
  });

  it("accepts only configured locales", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("xx")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

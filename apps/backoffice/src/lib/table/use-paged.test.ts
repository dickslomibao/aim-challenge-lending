import { describe, expect, it } from "vitest";

import { matchesSearch, pageOf } from "./use-paged";

const rows = Array.from({ length: 68 }, (_, i) => i + 1);

describe("pageOf", () => {
  it("returns the page's rows and the total", () => {
    expect(pageOf(rows, 1, 10)).toEqual({
      page: 1,
      total: 68,
      rows: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    });
    expect(pageOf(rows, 7, 10).rows).toEqual([61, 62, 63, 64, 65, 66, 67, 68]);
  });

  it("stays within the pages when the page is past the end", () => {
    expect(pageOf(rows.slice(0, 15), 7, 10)).toMatchObject({ page: 2, total: 15 });
  });
});

describe("matchesSearch", () => {
  it("matches any field, ignoring case and surrounding spaces; empty matches all", () => {
    expect(matchesSearch(" JOEL ", "APP-1035", "Joel Reyes")).toBe(true);
    expect(matchesSearch("app-10", "APP-1035", null)).toBe(true);
    expect(matchesSearch("rosa", "APP-1035", "Joel Reyes")).toBe(false);
    expect(matchesSearch("", "anything")).toBe(true);
  });
});

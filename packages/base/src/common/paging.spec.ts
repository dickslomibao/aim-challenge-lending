import { describe, expect, it } from "@jest/globals";
import type { ProblemFieldError } from "@whitebank/core";

import { likePattern, readPaging, wantsPage } from "./paging";

describe("paging", () => {
  it("reads page and page size with defaults", () => {
    const errors: ProblemFieldError[] = [];
    expect(readPaging({}, 10, errors)).toEqual({ page: 1, pageSize: 10 });
    expect(readPaging({ page: "3", pageSize: "50" }, 10, errors)).toEqual({
      page: 3,
      pageSize: 50,
    });
    expect(errors).toEqual([]);
  });

  it("flags an invalid page and page size", () => {
    const errors: ProblemFieldError[] = [];
    readPaging({ page: "0", pageSize: "25" }, 10, errors);
    expect(errors).toEqual([
      { field: "page", code: "page_invalid" },
      { field: "pageSize", code: "page_size_invalid" },
    ]);
  });

  it("knows when a page is asked for", () => {
    expect(wantsPage({})).toBe(false);
    expect(wantsPage({ page: "1" })).toBe(true);
    expect(wantsPage({ pageSize: "20" })).toBe(true);
  });

  it("escapes LIKE wildcards in the search", () => {
    expect(likePattern("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
});

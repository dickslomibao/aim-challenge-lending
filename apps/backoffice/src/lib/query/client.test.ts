import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { browserRetry, makeQueryClient } from "./client";

describe("makeQueryClient", () => {
  it("never retries on the server, so a failing API call does not delay the page", () => {
    // This file runs in the node environment, where TanStack's isServer is true.
    expect(makeQueryClient().getDefaultOptions().queries?.retry).toBe(false);
  });
});

describe("browserRetry", () => {
  it("retries server errors and network failures up to twice", () => {
    expect(browserRetry(0, new ApiError(502, "upstream_unavailable"))).toBe(true);
    expect(browserRetry(1, new TypeError("fetch failed"))).toBe(true);
    expect(browserRetry(2, new ApiError(500, "internal"))).toBe(false);
  });

  it("never retries a 4xx answer", () => {
    for (const status of [400, 401, 403, 404, 409])
      expect(browserRetry(0, new ApiError(status, "x"))).toBe(false);
  });
});

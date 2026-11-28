// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { browserRetry, makeQueryClient } from "./client";

describe("makeQueryClient in the browser", () => {
  it("uses the browser retry rule", () => {
    expect(makeQueryClient().getDefaultOptions().queries?.retry).toBe(browserRetry);
  });
});

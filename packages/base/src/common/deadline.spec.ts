import { describe, expect, it } from "@jest/globals";
import { CoreUnavailableError } from "@whitebank/contracts";

import {
  readCoreTimeoutMs,
  readDecisionTimeoutMs,
  readESignTimeoutMs,
  withDeadline,
} from "./deadline";

describe("withDeadline", () => {
  it("returns the answer when it arrives in time", async () => {
    await expect(withDeadline(Promise.resolve("core"), 50)).resolves.toBe("core");
  });

  it("rejects with a timeout when the answer never comes", async () => {
    const hung = new Promise<never>(() => {});
    await expect(withDeadline(hung, 20)).rejects.toEqual(new CoreUnavailableError("timeout"));
  });

  it("passes the service's own error through", async () => {
    const down = Promise.reject(new CoreUnavailableError("outage"));
    await expect(withDeadline(down, 50)).rejects.toMatchObject({ reason: "outage" });
  });
});

describe("timeout settings", () => {
  it.each([
    ["core", readCoreTimeoutMs],
    ["decision", readDecisionTimeoutMs],
    ["e-signature", readESignTimeoutMs],
  ])("%s: reads a positive whole number of milliseconds, defaulting to 3000", (_name, read) => {
    expect(read("250")).toBe(250);
    for (const raw of [undefined, "", "0", "-5", "1.5", "abc"]) expect(read(raw)).toBe(3000);
  });
});

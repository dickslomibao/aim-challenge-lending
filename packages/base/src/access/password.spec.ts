import { describe, expect, it } from "@jest/globals";

import { defaultPassword, hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("12345678");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("12345678");
    await expect(verifyPassword("12345678", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong", hash)).resolves.toBe(false);
  });

  it("salts each hash, so equal passwords give different hashes", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("rejects malformed stored values", async () => {
    await expect(verifyPassword("x", "plaintext")).resolves.toBe(false);
  });

  it("defaults to 12345678 when DEFAULT_USER_PASSWORD is unset", () => {
    const saved = process.env.DEFAULT_USER_PASSWORD;
    delete process.env.DEFAULT_USER_PASSWORD;
    expect(defaultPassword()).toBe("12345678");
    process.env.DEFAULT_USER_PASSWORD = saved;
  });
});

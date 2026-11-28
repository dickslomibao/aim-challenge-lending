import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";

import { accountKey, clientAddress, loginThrottlers } from "./login-limits";

const SECRET = "test-internal-proxy-secret-0123456789abcdef";

describe("sign-in limit keys", () => {
  beforeEach(() => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
  });
  afterEach(() => {
    delete process.env.INTERNAL_PROXY_SECRET;
  });

  it("uses the forwarded address only from the trusted backoffice", () => {
    const forwarded = { ip: "10.0.0.5", headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } };
    expect(
      clientAddress({
        ...forwarded,
        headers: { ...forwarded.headers, "x-internal-proxy": SECRET },
      }),
    ).toBe("203.0.113.7");
    expect(clientAddress(forwarded)).toBe("10.0.0.5"); // no secret: header ignored
    expect(
      clientAddress({
        ...forwarded,
        headers: { ...forwarded.headers, "x-internal-proxy": "guess" },
      }),
    ).toBe("10.0.0.5");
  });

  it("ignores X-Forwarded-For when no secret is configured", () => {
    delete process.env.INTERNAL_PROXY_SECRET;
    expect(
      clientAddress({
        ip: "10.0.0.5",
        headers: { "x-forwarded-for": "1.2.3.4", "x-internal-proxy": "" },
      }),
    ).toBe("10.0.0.5");
  });

  it("keys the account on the normalized email", () => {
    expect(accountKey({ body: { email: "  Leo@WhiteBank.test " } })).toBe("leo@whitebank.test");
    expect(accountKey({ body: {} })).toBe("");
  });

  it("defines a per-client and a per-account limit", () => {
    expect(loginThrottlers().map((t) => t.name)).toEqual(["loginAccount", "login"]);
  });

  it("trusts nobody when the configured secret is the .env.example placeholder or too short", () => {
    const forged = { ip: "10.0.0.5", headers: { "x-forwarded-for": "1.2.3.4" } };
    for (const weak of ["change-me-to-the-same-random-string-in-both-apps", "short"]) {
      process.env.INTERNAL_PROXY_SECRET = weak;
      expect(
        clientAddress({ ...forged, headers: { ...forged.headers, "x-internal-proxy": weak } }),
      ).toBe("10.0.0.5");
    }
  });
});

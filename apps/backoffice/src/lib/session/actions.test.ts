import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requestHeaders = vi.hoisted(() => new Map<string, string>());
const cookieJar = vi.hoisted(() => ({ set: vi.fn(), delete: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => requestHeaders.get(name.toLowerCase()) ?? null }),
  cookies: async () => cookieJar,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/api/server", () => ({ API_URL: "http://api.test" }));

import { signIn } from "./actions";

const api = vi.fn(
  async () =>
    new Response(JSON.stringify({ token: "t", expiresAt: "2030-01-01T00:00:00.000Z" }), {
      status: 200,
    }),
);

beforeEach(() => {
  requestHeaders.clear();
  cookieJar.set.mockClear();
  api.mockClear();
  vi.stubGlobal("fetch", api);
});
afterEach(() => vi.unstubAllGlobals());

describe("signIn", () => {
  it("forwards the proxy-reported address with the shared secret", async () => {
    process.env.INTERNAL_PROXY_SECRET = "s3cret";
    requestHeaders.set("x-forwarded-for", "198.51.100.66, 203.0.113.9");
    await expect(signIn("leo.santiago@whitebank.test", "12345678")).resolves.toEqual({ ok: true });
    // The last hop is the one our own proxy added; the first is whatever the client sent.
    expect(api).toHaveBeenCalledWith(
      "http://api.test/auth/login",
      expect.objectContaining({
        headers: expect.objectContaining({
          "X-Forwarded-For": "203.0.113.9",
          "X-Internal-Proxy": "s3cret",
        }),
      }),
    );
    delete process.env.INTERNAL_PROXY_SECRET;
  });

  it("ignores X-Real-IP unless TRUST_X_REAL_IP=true", async () => {
    process.env.INTERNAL_PROXY_SECRET = "s3cret";
    requestHeaders.set("x-real-ip", "198.51.100.66"); // client-controlled behind many proxies
    requestHeaders.set("x-forwarded-for", "203.0.113.9");
    await signIn("leo.santiago@whitebank.test", "12345678");
    const first = (api.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    expect(first["X-Forwarded-For"]).toBe("203.0.113.9");

    process.env.TRUST_X_REAL_IP = "true";
    await signIn("leo.santiago@whitebank.test", "12345678");
    const second = (api.mock.calls[1] as unknown as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    expect(second["X-Forwarded-For"]).toBe("198.51.100.66");
    delete process.env.TRUST_X_REAL_IP;
    delete process.env.INTERNAL_PROXY_SECRET;
  });

  it("sends no address without the shared secret", async () => {
    requestHeaders.set("x-forwarded-for", "203.0.113.9");
    await signIn("leo.santiago@whitebank.test", "12345678");
    const sent = (api.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    expect(sent["X-Forwarded-For"]).toBeUndefined();
    expect(sent["X-Internal-Proxy"]).toBeUndefined();
  });

  it("stores the token only in an httpOnly cookie", async () => {
    await signIn("leo.santiago@whitebank.test", "12345678");
    expect(cookieJar.set).toHaveBeenCalledWith(
      "wb_session",
      "t",
      expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    );
  });

  it("maps a wrong password to invalid_credentials", async () => {
    api.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "invalid_credentials" }), { status: 401 }),
    );
    await expect(signIn("leo.santiago@whitebank.test", "x")).resolves.toEqual({
      ok: false,
      code: "invalid_credentials",
    });
    expect(cookieJar.set).not.toHaveBeenCalled();
  });
});

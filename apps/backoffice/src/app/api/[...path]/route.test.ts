import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/server", () => ({
  API_URL: "http://api.test",
  authHeader: async () => ({ Authorization: "Bearer session-token" }),
}));

import { GET, PATCH, POST } from "./route";

const upstream = vi.fn(
  async () =>
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
);
beforeEach(() => {
  upstream.mockClear();
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => vi.unstubAllGlobals());

const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) });
function req(method: string, path: string, headers: Record<string, string> = {}, body?: string) {
  return new NextRequest(`http://app.test/api/${path}`, {
    method,
    headers: { host: "app.test", ...headers },
    body,
  });
}

describe("/api proxy", () => {
  it("forwards a GET with the session token from the server", async () => {
    const res = await GET(req("GET", "users"), ctx("users"));
    expect(res.status).toBe(200);
    expect(upstream).toHaveBeenCalledWith(
      "http://api.test/users",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ Authorization: "Bearer session-token" }),
      }),
    );
  });

  it("forwards the products area, including one product by code", async () => {
    await GET(req("GET", "products"), ctx("products"));
    await GET(req("GET", "products/PL"), ctx("products", "PL"));
    expect(upstream).toHaveBeenNthCalledWith(1, "http://api.test/products", expect.anything());
    expect(upstream).toHaveBeenNthCalledWith(2, "http://api.test/products/PL", expect.anything());
  });

  it("forwards the applicants and applications areas", async () => {
    await GET(req("GET", "applicants"), ctx("applicants"));
    await GET(req("GET", "applications/abc"), ctx("applications", "abc"));
    expect(upstream).toHaveBeenNthCalledWith(1, "http://api.test/applicants", expect.anything());
    expect(upstream).toHaveBeenNthCalledWith(
      2,
      "http://api.test/applications/abc",
      expect.anything(),
    );
  });

  it("forwards the decisioning and simulated-services areas", async () => {
    await GET(req("GET", "decisioning/config"), ctx("decisioning", "config"));
    await GET(req("GET", "simulated-services"), ctx("simulated-services"));
    await PATCH(
      req(
        "PATCH",
        "simulated-services/bureau",
        { origin: "http://app.test", "content-type": "application/json" },
        '{"mode":"outage"}',
      ),
      ctx("simulated-services", "bureau"),
    );
    expect(upstream).toHaveBeenNthCalledWith(
      1,
      "http://api.test/decisioning/config",
      expect.anything(),
    );
    expect(upstream).toHaveBeenNthCalledWith(
      2,
      "http://api.test/simulated-services",
      expect.anything(),
    );
    expect(upstream).toHaveBeenNthCalledWith(
      3,
      "http://api.test/simulated-services/bureau",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("forwards the reports area", async () => {
    await GET(req("GET", "reports/origination-funnel"), ctx("reports", "origination-funnel"));
    expect(upstream).toHaveBeenCalledWith(
      "http://api.test/reports/origination-funnel",
      expect.anything(),
    );
  });

  it("forwards the audit-events area", async () => {
    await GET(req("GET", "audit-events/verify"), ctx("audit-events", "verify"));
    expect(upstream).toHaveBeenCalledWith("http://api.test/audit-events/verify", expect.anything());
  });

  it("never proxies auth endpoints, so tokens cannot reach the browser", async () => {
    const res = await POST(
      req(
        "POST",
        "auth/login",
        { origin: "http://app.test", "content-type": "application/json" },
        "{}",
      ),
      ctx("auth", "login"),
    );
    expect(res.status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each([["AUTH", "login"], ["Auth", "login"], ["health"], ["users", "..", "auth"]])(
    "refuses paths outside the allowlist: /%s",
    async (...path: string[]) => {
      const res = await POST(
        req(
          "POST",
          path.join("/"),
          { origin: "http://app.test", "content-type": "application/json" },
          "{}",
        ),
        ctx(...path),
      );
      expect(res.status).toBe(404);
      expect(upstream).not.toHaveBeenCalled();
    },
  );

  it("refuses a cross-origin write (403 origin_mismatch)", async () => {
    const res = await PATCH(
      req(
        "PATCH",
        "users/u1",
        { origin: "http://evil.test", "content-type": "application/json" },
        "{}",
      ),
      ctx("users", "u1"),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("origin_mismatch");
    expect(body.detail).toEqual(expect.any(String));
    expect(upstream).not.toHaveBeenCalled();
  });

  it("refuses a write without an Origin header", async () => {
    const res = await POST(
      req("POST", "users", { "content-type": "application/json" }, "{}"),
      ctx("users"),
    );
    expect(res.status).toBe(403);
  });

  it("refuses a non-JSON write (415), e.g. a plain form post", async () => {
    const res = await POST(
      req(
        "POST",
        "users",
        { origin: "http://app.test", "content-type": "text/plain" },
        '{"name":"x"}',
      ),
      ctx("users"),
    );
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual(
      expect.objectContaining({ code: "unsupported_media_type", title: "Unsupported Media Type" }),
    );
    expect(upstream).not.toHaveBeenCalled();
  });

  it("forwards a same-origin JSON write", async () => {
    const res = await POST(
      req(
        "POST",
        "users",
        { origin: "http://app.test", "content-type": "application/json" },
        '{"name":"x"}',
      ),
      ctx("users"),
    );
    expect(res.status).toBe(200);
    expect(upstream).toHaveBeenCalledWith(
      "http://api.test/users",
      expect.objectContaining({ method: "POST", body: '{"name":"x"}' }),
    );
  });

  it("answers 502 upstream_unavailable as problem+json when the API is down", async () => {
    upstream.mockRejectedValueOnce(new TypeError("fetch failed"));
    const res = await GET(req("GET", "users"), ctx("users"));
    expect(res.status).toBe(502);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(await res.json()).toEqual(
      expect.objectContaining({ code: "upstream_unavailable", detail: expect.any(String) }),
    );
  });
});

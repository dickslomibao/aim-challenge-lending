import { type NextRequest } from "next/server";

import { API_URL, authHeader } from "@/lib/api/server";

/** API areas the browser may reach through this proxy. Add a feature's area here when it lands. */
const PROXIED = new Set([
  "me",
  "users",
  "roles",
  "permissions",
  "products",
  "decisioning",
  "simulated-services",
  "applicants",
  "applications",
  "audit-events",
  "reports",
]);

/**
 * RFC 9457 problem response from the proxy itself (ADR-003 R1). Titles and details match the
 * API's for the same code (packages/core problem.filter.ts); copied, since the backoffice must
 * not import the server package.
 */
function problem(status: number, code: string, title: string, detail: string) {
  return Response.json(
    { type: `https://whitebank.test/problems/${code}`, title, status, detail, code },
    { status, headers: { "content-type": "application/problem+json" } },
  );
}

/** The browser origin must be this app's own host (CSRF check for state-changing calls). */
function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Same-origin proxy to the API (ADR-002 R2). Adds the session token from the httpOnly cookie,
 * so browser code never sees it. The API enforces every permission. Hardening:
 * - Only allowlisted areas are proxied (`PROXIED`); `auth/*` never is, so tokens stay on the server.
 * - POST/PATCH need a same-origin `Origin` header and a JSON body (CSRF).
 */
async function forward(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  // Allowlist: only these API areas are reachable from the browser. Anything else, including
  // auth/* in any letter case and dot segments, is refused before calling the API.
  if (!PROXIED.has(path[0] ?? "") || path.some((segment) => segment === "." || segment === "..")) {
    return problem(404, "not_found", "Not Found", "The requested resource was not found.");
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  if (hasBody) {
    if (!sameOrigin(request))
      return problem(
        403,
        "origin_mismatch",
        "Cross-origin request refused",
        "This request must come from the app itself.",
      );
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return problem(
        415,
        "unsupported_media_type",
        "Unsupported Media Type",
        "Send the request body as JSON (UTF-8).",
      );
    }
  }

  const target = `${API_URL}/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      cache: "no-store",
      headers: {
        ...(hasBody ? { "content-type": "application/json" } : {}),
        ...(await authHeader()),
      },
      body: hasBody ? await request.text() : undefined,
    });
  } catch {
    // API down or unreachable: still answer with a problem body (ADR-003 R1).
    return problem(
      502,
      "upstream_unavailable",
      "Bad Gateway",
      "The service is unavailable. Try again later.",
    );
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  });
}

export { forward as GET, forward as POST, forward as PATCH };

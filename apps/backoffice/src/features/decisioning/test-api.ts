import { vi } from "vitest";

import { mockDecisioningConfig } from "./mock-data";

/** In-memory stand-in for the `/api` proxy's decisioning area. `failing` answers 500. */
export function installFakeDecisioningApi({ failing = false } = {}) {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
    });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input).replace(/^\/api/, "");
    if (failing)
      return json(500, {
        type: "about:blank",
        title: "Internal Server Error",
        status: 500,
        code: "internal",
        detail: "Something went wrong.",
      });
    if (path === "/decisioning/config") return json(200, mockDecisioningConfig);
    return json(404, {
      type: "about:blank",
      title: "Not Found",
      status: 404,
      code: "not_found",
      detail: "Not found.",
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

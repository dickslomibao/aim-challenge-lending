import { vi } from "vitest";

import type { SimulatedServiceDto } from "./api";
import { mockSimulatedServices } from "./mock-data";

/**
 * In-memory stand-in for the `/api` proxy's simulated-services area: PATCH changes the mode the
 * next GET returns. `failNextPatch` answers the next switch with a 403 problem.
 */
export function installFakeSimulatorsApi() {
  const services: SimulatedServiceDto[] = structuredClone(mockSimulatedServices);
  let failNextPatch = false;
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
    });
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, "");
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? (JSON.parse(String(init.body)) as { mode: string }) : undefined;
    calls.push({ method, path, body });
    if (method === "GET" && path === "/simulated-services") return json(200, services);
    const key = /^\/simulated-services\/([^/]+)$/.exec(path)?.[1];
    if (method === "PATCH" && key) {
      if (failNextPatch) {
        failNextPatch = false;
        return json(403, {
          type: "about:blank",
          title: "Forbidden",
          status: 403,
          code: "forbidden",
          detail: "Requires permission simulators.manage.",
        });
      }
      const service = services.find((s) => s.key === key);
      if (!service || !body)
        return json(404, {
          type: "about:blank",
          title: "Not Found",
          status: 404,
          code: "not_found",
          detail: "Simulated service was not found.",
        });
      service.mode = body.mode;
      return json(200, service);
    }
    return json(404, {
      type: "about:blank",
      title: "Not Found",
      status: 404,
      code: "not_found",
      detail: "Not found.",
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return {
    fetchMock,
    calls,
    failNextPatch: () => {
      failNextPatch = true;
    },
  };
}

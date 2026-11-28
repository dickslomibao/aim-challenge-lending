import { vi } from "vitest";

import { mockProductDtos } from "./mock-data";

/**
 * In-memory stand-in for the `/api/*` proxy's products area, so component tests run the real
 * queries and error mapping. `coreDown` mimics the simulated core's outage; `coreUnknown` a
 * core that answers but does not know the code; `failing` makes every call answer 500.
 */
export function installFakeProductsApi({
  coreDown = false,
  coreUnknown = false,
  failing = false,
} = {}) {
  const products = mockProductDtos.map((p) =>
    coreDown || coreUnknown
      ? { ...p, coreProduct: { code: p.coreProduct.code, name: null }, coreAvailable: !coreDown }
      : p,
  );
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
    if (path === "/products") return json(200, products);
    const code = /^\/products\/([^/]+)$/.exec(path)?.[1];
    const product = products.find((p) => p.code === code);
    if (product) return json(200, product);
    return json(404, {
      type: "about:blank",
      title: "Not Found",
      status: 404,
      code: "not_found",
      detail: "Product was not found.",
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

import { vi } from "vitest";

import { isPaged, pagedApplications } from "./test-paging";

import { mockProductDtos } from "../products/mock-data";
import { mariaApproved, mockApplicants, mockApplicationDtos, mockSummaries } from "./mock-data";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
  });
const problem = (status: number, code: string, errors?: { field: string; code: string }[]) =>
  json(status, { type: "about:blank", title: code, status, code, detail: code, errors });

/**
 * In-memory stand-in for the `/api/*` proxy's applications, applicants and products areas, so
 * component tests run the real queries, mutation and error mapping. POST answers like the API:
 * 400 with field errors for an amount above ₱500,000, otherwise Maria's approved application.
 */
export function installFakeApplicationsApi({
  failing = false,
  postResult,
}: { failing?: boolean; postResult?: () => Response } = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, "");
    if (failing) return problem(500, "internal");
    if (init?.method === "POST" && path === "/applications") {
      if (postResult) return postResult();
      const body = JSON.parse(String(init.body)) as { amount: string };
      if (Number(body.amount) > 500000)
        return problem(400, "validation", [{ field: "amount", code: "amount_out_of_range" }]);
      return json(201, mariaApproved);
    }
    if (path === "/applications") return json(200, mockSummaries);
    // The paged form (the lists): filtered and paged like the API.
    const url = new URL(path, "http://test");
    if (url.pathname === "/applications" && isPaged(url))
      return json(200, pagedApplications(mockSummaries, url));
    if (path === "/applicants") return json(200, mockApplicants);
    if (path === "/products") return json(200, mockProductDtos);
    const id = /^\/applications\/([^/]+)$/.exec(path)?.[1];
    const found = mockApplicationDtos.find((a) => a.id === id);
    if (found) return json(200, found);
    return problem(404, "not_found");
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

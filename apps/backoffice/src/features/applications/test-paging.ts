import type { ApplicationSummary } from "./types";

const manilaDay = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));

/**
 * What the API's paged `GET /applications` returns for these rows and this request: filtered by
 * status, q, product, from / to and limit (against `authorityLimit`), then one page. Tests only.
 */
export function pagedApplications(
  rows: readonly ApplicationSummary[],
  url: URL,
  authorityLimit: string | null = null,
) {
  const p = url.searchParams;
  const statuses = p.get("status")?.split(",");
  const q = p.get("q")?.toLowerCase();
  const product = p.get("product");
  const from = p.get("from");
  const to = p.get("to");
  const limit = p.get("limit");
  const page = Number(p.get("page") ?? 1);
  const pageSize = Number(p.get("pageSize") ?? 10);
  const filtered = rows.filter(
    (a) =>
      (!statuses || statuses.includes(a.status)) &&
      (!q || a.reference.toLowerCase().includes(q) || a.applicant.name.toLowerCase().includes(q)) &&
      (!product || a.product.code === product) &&
      (!from || manilaDay(a.createdAt) >= from) &&
      (!to || manilaDay(a.createdAt) <= to) &&
      (!limit ||
        authorityLimit === null ||
        Number(a.recommendation?.amount ?? a.amount) > Number(authorityLimit) ===
          (limit === "above")),
  );
  return {
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    total: filtered.length,
    page,
    pageSize,
  };
}

/** Whether a request is for the paged form. */
export const isPaged = (url: URL) =>
  url.searchParams.has("page") || url.searchParams.has("pageSize");

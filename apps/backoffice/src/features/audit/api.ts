import type { ListView } from "@/lib/table/list-view";

import {
  AUDIT_PAGE_SIZE,
  auditCategories,
  type AuditCategory,
  type AuditFilters,
  type AuditPage,
} from "./types";

/** Shapes returned by the API (packages/base AuditService). */
export type AuditPageDto = {
  events: {
    seq: number;
    at: string;
    actor: { id: string; name: string } | null;
    category: string;
    action: string;
    entity: { type: string; id: string; label: string };
    detail: Record<string, unknown>;
  }[];
  page: number;
  pageSize: number;
  total: number;
};

const isCategory = (v: string): v is AuditCategory => auditCategories.some((c) => c === v);

/** The audit log's filters kept in the URL (spec "View in the URL"); the search is `q`. */
export const auditFilterKeys = ["category", "from", "to"] as const;
export type AuditView = ListView<(typeof auditFilterKeys)[number]>;

/** The API filters for a view (an unknown category is left out). */
export const auditFiltersOf = (view: AuditView): AuditFilters => ({
  q: view.q,
  category: isCategory(view.category) ? view.category : "",
  from: view.from,
  to: view.to,
});

/** One query-key factory for the feature (ADR-002 R3). */
export const auditKeys = {
  all: ["audit"] as const,
  list: (filters: AuditFilters, page: number, pageSize: number) =>
    [...auditKeys.all, "list", filters, page, pageSize] as const,
  chain: () => [...auditKeys.all, "chain"] as const,
};

/** Events in a category from a newer API are dropped rather than shown with raw keys. */
export const toAuditPage = (dto: AuditPageDto): AuditPage => ({
  events: dto.events.flatMap((e) =>
    isCategory(e.category) ? [{ ...e, category: e.category }] : [],
  ),
  page: dto.page,
  pageSize: dto.pageSize,
  total: dto.total,
});

/** `/audit-events?…` for the filters and the page; empty filters and the defaults are left out. */
export function auditPath(filters: AuditFilters, page = 1, pageSize = AUDIT_PAGE_SIZE): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (page !== 1) params.set("page", String(page));
  if (pageSize !== AUDIT_PAGE_SIZE) params.set("pageSize", String(pageSize));
  const query = params.toString();
  return query ? `/audit-events?${query}` : "/audit-events";
}

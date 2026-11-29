import { auditCategories, type AuditCategory, type AuditFilters, type AuditPage } from "./types";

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
  nextBefore: number | null;
};

/** One query-key factory for the feature (ADR-002 R3). */
export const auditKeys = {
  all: ["audit"] as const,
  list: (filters: AuditFilters) => [...auditKeys.all, "list", filters] as const,
  chain: () => [...auditKeys.all, "chain"] as const,
};

const isCategory = (v: string): v is AuditCategory => auditCategories.some((c) => c === v);

/** Events in a category from a newer API are dropped rather than shown with raw keys. */
export const toAuditPage = (dto: AuditPageDto): AuditPage => ({
  events: dto.events.flatMap((e) =>
    isCategory(e.category) ? [{ ...e, category: e.category }] : [],
  ),
  nextBefore: dto.nextBefore,
});

/** `/audit-events?…` for the filters and an optional cursor; empty filters are left out. */
export function auditPath(filters: AuditFilters, before: number | null): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (before !== null) params.set("before", String(before));
  const query = params.toString();
  return query ? `/audit-events?${query}` : "/audit-events";
}

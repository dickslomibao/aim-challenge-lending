/** UI shapes for the audit log. api.ts maps the API's AuditEventView into these. */
export const auditCategories = ["application", "user", "simulator", "sign_in"] as const;
export type AuditCategory = (typeof auditCategories)[number];

export type AuditEvent = {
  seq: number;
  at: string;
  /** Null when the system acted (e.g. the decision, the automatic e-signature send). */
  actor: { id: string; name: string } | null;
  category: AuditCategory;
  action: string;
  entity: { type: string; id: string; label: string };
  /** Before/after for changes, or the step's detail. */
  detail: Record<string, unknown>;
};

export type AuditPage = { events: AuditEvent[]; nextBefore: number | null };
export type ChainStatus = { intact: boolean; count: number; brokenAt: number | null };

/** Filters as the page holds them; empty strings mean "no filter". */
export type AuditFilters = { q: string; category: AuditCategory | ""; from: string; to: string };
export const noFilters: AuditFilters = { q: "", category: "", from: "", to: "" };

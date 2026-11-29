import { createHash } from "node:crypto";

/** The fields an audit event's hash covers, in their stored form (money as decimal strings). */
export type AuditContent = {
  tenantId: string;
  seq: number;
  at: string;
  actorId: string | null;
  actorName: string | null;
  category: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  detail: Record<string, unknown>;
};

/**
 * JSON with object keys sorted at every level and `undefined` dropped, so the same content always
 * gives the same text (the database's jsonb reorders keys; this does not depend on that).
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v ?? null)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** sha256 over the previous event's hash and this event's canonical content (hex). */
export function auditHash(prevHash: string | null, content: AuditContent): string {
  return createHash("sha256")
    .update(`${prevHash ?? ""}\n${canonicalJson(content)}`)
    .digest("hex");
}

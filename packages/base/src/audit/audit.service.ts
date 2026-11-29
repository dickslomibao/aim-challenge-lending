import { Injectable } from "@nestjs/common";
import { problems, type Principal, type ProblemFieldError } from "@whitebank/core";
import { DataSource, type EntityManager } from "typeorm";

import { auditHash, type AuditContent } from "./audit-hash";

export const AUDIT_CATEGORIES = ["application", "user", "simulator", "sign_in"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

/** One action to record: who (null = the system), what, on which record, with what detail. */
export type AuditEntry = {
  tenantId: string;
  actorId: string | null;
  category: AuditCategory;
  action: string;
  entity: { type: string; id: string; label: string };
  /** Before/after for changes, or the step's detail. Never secrets. */
  detail?: Record<string, unknown>;
};

export type AuditEventView = {
  seq: number;
  at: string;
  actor: { id: string; name: string } | null;
  category: AuditCategory;
  action: string;
  entity: { type: string; id: string; label: string };
  detail: Record<string, unknown>;
};

export type AuditPage = { events: AuditEventView[]; nextBefore: number | null };
export type ChainStatus = { intact: boolean; count: number; brokenAt: number | null };

type Row = {
  tenant_id: string;
  seq: string;
  at: Date;
  actor_id: string | null;
  actor_name: string | null;
  category: AuditCategory;
  action: string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  detail: Record<string, unknown>;
  prev_hash: string | null;
  hash: string;
};

const PAGE = 50;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day ("2026-02-30" is not): the parts survive a round trip through Date. */
function isCalendarDay(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

const contentOf = (r: Row): AuditContent => ({
  tenantId: r.tenant_id,
  seq: Number(r.seq),
  at: r.at.toISOString(),
  actorId: r.actor_id,
  actorName: r.actor_name,
  category: r.category,
  action: r.action,
  entityType: r.entity_type,
  entityId: r.entity_id,
  entityLabel: r.entity_label,
  detail: r.detail,
});

/**
 * The audit log (LND-PLT-004, AGENTS.md › Audit log): append-only and hash-chained per bank.
 * `record()` runs inside the caller's transaction, so an action and its audit event commit or
 * roll back together; the database refuses any update or delete of an event.
 */
@Injectable()
export class AuditService {
  constructor(private readonly db: DataSource) {}

  /** Appends one event to the bank's chain. `q` must be inside a transaction. */
  async record(q: EntityManager, entry: AuditEntry): Promise<void> {
    if (!q.queryRunner?.isTransactionActive)
      throw new Error("AuditService.record() must run inside a transaction");
    // One writer per bank until the caller's transaction ends, so seq and the chain stay in order.
    await q.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`audit:${entry.tenantId}`]);
    const [actor] = entry.actorId
      ? await q.query<{ full_name: string }[]>(`SELECT full_name FROM users WHERE id = $1`, [
          entry.actorId,
        ])
      : [];
    const [last] = await q.query<{ seq: string; hash: string }[]>(
      `SELECT seq, hash FROM audit_events WHERE tenant_id = $1 ORDER BY seq DESC LIMIT 1`,
      [entry.tenantId],
    );
    const content: AuditContent = {
      tenantId: entry.tenantId,
      seq: last ? Number(last.seq) + 1 : 1,
      // Milliseconds, set here: the stored time and the hashed time are the same value.
      at: new Date().toISOString(),
      actorId: entry.actorId,
      actorName: actor?.full_name ?? null,
      category: entry.category,
      action: entry.action,
      entityType: entry.entity.type,
      entityId: entry.entity.id,
      entityLabel: entry.entity.label,
      // Round-tripped through JSON so the hash sees what jsonb will return.
      detail: JSON.parse(JSON.stringify(entry.detail ?? {})) as Record<string, unknown>,
    };
    const prevHash = last?.hash ?? null;
    await q.query(
      `INSERT INTO audit_events (tenant_id, seq, at, actor_id, actor_name, category, action,
         entity_type, entity_id, entity_label, detail, prev_hash, hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        content.tenantId,
        content.seq,
        content.at,
        content.actorId,
        content.actorName,
        content.category,
        content.action,
        content.entityType,
        content.entityId,
        content.entityLabel,
        JSON.stringify(content.detail),
        prevHash,
        auditHash(prevHash, content),
      ],
    );
  }

  /** Runs `record()` in a transaction of its own, for actions that have none. */
  recordAlone(entry: AuditEntry): Promise<void> {
    return this.db.transaction((q) => this.record(q, entry));
  }

  /** The bank's events newest first, 50 at a time; filters by category, text and dates. */
  async list(me: Principal, query: Record<string, unknown>): Promise<AuditPage> {
    const errors: ProblemFieldError[] = [];
    const text = (key: string) => {
      const v = query[key];
      return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
    };
    const category = text("category");
    if (category && !AUDIT_CATEGORIES.some((c) => c === category))
      errors.push({ field: "category", code: "category_invalid" });
    const from = text("from");
    const to = text("to");
    for (const [field, v] of [
      ["from", from],
      ["to", to],
    ] as const)
      if (v && !isCalendarDay(v)) errors.push({ field, code: "date_invalid" });
    const before = text("before");
    if (before && !/^\d{1,18}$/.test(before))
      errors.push({ field: "before", code: "cursor_invalid" });
    const search = text("q");
    if (search && search.length > 100) errors.push({ field: "q", code: "search_too_long" });
    if (errors.length) throw problems.validation(errors);

    const like = search ? `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const rows = await this.db.query<Row[]>(
      `SELECT * FROM audit_events
        WHERE tenant_id = $1
          AND ($2::text IS NULL OR category = $2)
          AND ($3::text IS NULL OR actor_name ILIKE $3 OR entity_label ILIKE $3 OR action ILIKE $3)
          AND ($4::date IS NULL OR at >= ($4::date)::timestamp AT TIME ZONE 'Asia/Manila')
          AND ($5::date IS NULL OR at < ($5::date + 1)::timestamp AT TIME ZONE 'Asia/Manila')
          AND ($6::bigint IS NULL OR seq < $6)
        ORDER BY seq DESC LIMIT ${PAGE + 1}`,
      [me.tenantId, category, like, from, to, before],
    );
    const page = rows.slice(0, PAGE);
    return {
      events: page.map((r) => ({
        seq: Number(r.seq),
        at: r.at.toISOString(),
        actor: r.actor_id ? { id: r.actor_id, name: r.actor_name ?? "" } : null,
        category: r.category,
        action: r.action,
        entity: { type: r.entity_type, id: r.entity_id, label: r.entity_label },
        detail: r.detail,
      })),
      nextBefore: rows.length > PAGE ? Number(page[page.length - 1].seq) : null,
    };
  }

  /** Recomputes the bank's chain: intact, how many events, and the first that does not match. */
  async verify(tenantId: string): Promise<ChainStatus> {
    const rows = await this.db.query<Row[]>(
      `SELECT * FROM audit_events WHERE tenant_id = $1 ORDER BY seq`,
      [tenantId],
    );
    let prev: string | null = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const ok =
        Number(r.seq) === i + 1 && r.prev_hash === prev && r.hash === auditHash(prev, contentOf(r));
      if (!ok) return { intact: false, count: rows.length, brokenAt: Number(r.seq) };
      prev = r.hash;
    }
    return { intact: true, count: rows.length, brokenAt: null };
  }
}

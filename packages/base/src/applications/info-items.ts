/**
 * Documents a loan officer can request on a referred case (F2 step 3). Codes are stable; the
 * backoffice shows each with its own wording. Files are out of scope: requests and receipts are
 * recorded, not uploaded.
 */
export const INFO_ITEMS = [
  "bank_statements_3m",
  "payslips_3m",
  "employment_certificate",
  "valid_id",
  "proof_of_billing",
  "income_tax_return",
] as const;
export type InfoItem = (typeof INFO_ITEMS)[number];

export type InfoRequestView = {
  item: InfoItem;
  requestedAt: string;
  requestedBy: { id: string; name: string };
  receivedAt: string | null;
  receivedBy: { id: string; name: string } | null;
};

type InfoEvent = {
  at: Date;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  detail: Record<string, unknown>;
};

const itemsOf = (detail: Record<string, unknown>): InfoItem[] =>
  Array.isArray(detail.items)
    ? (detail.items as unknown[]).filter((i): i is InfoItem => INFO_ITEMS.some((k) => k === i))
    : [];

/**
 * Each requested document with its receipt, from the history (oldest first). A document asked for
 * again after it arrived starts a new line.
 */
export function infoRequestsFrom(events: InfoEvent[]): InfoRequestView[] {
  const lines: InfoRequestView[] = [];
  for (const e of events) {
    const actor = e.actor_id ? { id: e.actor_id, name: e.actor_name ?? "" } : null;
    if (e.action === "info_requested" && actor)
      for (const item of itemsOf(e.detail))
        lines.push({
          item,
          requestedAt: e.at.toISOString(),
          requestedBy: actor,
          receivedAt: null,
          receivedBy: null,
        });
    if (e.action === "info_received")
      for (const item of itemsOf(e.detail)) {
        const open = lines.find((l) => l.item === item && l.receivedAt === null);
        if (open) {
          open.receivedAt = e.at.toISOString();
          open.receivedBy = actor;
        }
      }
  }
  return lines;
}

/** Documents requested and not yet received. */
export const outstandingItems = (lines: InfoRequestView[]): InfoItem[] =>
  lines.filter((l) => l.receivedAt === null).map((l) => l.item);

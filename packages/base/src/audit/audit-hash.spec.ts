import { describe, expect, it } from "@jest/globals";

import { auditHash, canonicalJson, type AuditContent } from "./audit-hash";

const content: AuditContent = {
  tenantId: "00000000-0000-4000-8000-000000000001",
  seq: 1,
  at: "2026-11-29T10:00:00.000Z",
  actorId: "10000000-0000-4000-8000-000000000006",
  actorName: "Leo Santiago",
  category: "user",
  action: "user.limit_changed",
  entityType: "user",
  entityId: "10000000-0000-4000-8000-000000000002",
  entityLabel: "Ben Ocampo",
  detail: { before: { limit: "100000.00" }, after: { limit: "150000.00" } },
};

describe("canonicalJson", () => {
  it("sorts keys at every level and drops undefined", () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { y: 1, x: 0 }], c: undefined } })).toBe(
      '{"a":{"d":[2,{"x":0,"y":1}]},"b":1}',
    );
  });
});

describe("auditHash", () => {
  it("is stable for the same content regardless of key order", () => {
    const reordered = {
      ...content,
      detail: { after: { limit: "150000.00" }, before: { limit: "100000.00" } },
    };
    expect(auditHash(null, reordered)).toBe(auditHash(null, content));
  });

  it("matches a fixed vector", () => {
    expect(auditHash(null, content)).toBe(
      "4a5187711eedf663aff21852d93b5f2c9642be6e215dc2e30a41d314c6489d1f",
    );
  });

  it("changes when any field or the previous hash changes", () => {
    const base = auditHash(null, content);
    expect(auditHash("abc", content)).not.toBe(base);
    expect(auditHash(null, { ...content, detail: { after: { limit: "150000.01" } } })).not.toBe(
      base,
    );
    expect(auditHash(null, { ...content, seq: 2 })).not.toBe(base);
  });
});

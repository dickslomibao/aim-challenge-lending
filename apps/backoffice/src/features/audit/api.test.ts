import { describe, expect, it } from "vitest";

import { auditPath, toAuditPage } from "./api";
import { noFilters } from "./types";

describe("audit API mapping", () => {
  it("builds the path from the filters and the page, leaving empty filters and defaults out", () => {
    expect(auditPath(noFilters)).toBe("/audit-events");
    expect(auditPath({ q: "Ben", category: "user", from: "2026-11-01", to: "" }, 2, 20)).toBe(
      "/audit-events?q=Ben&category=user&from=2026-11-01&page=2&pageSize=20",
    );
  });

  it("drops events in a category it does not know", () => {
    const event = {
      seq: 1,
      at: "2026-11-29T10:00:00.000Z",
      actor: null,
      action: "x",
      entity: { type: "user", id: "u", label: "U" },
      detail: {},
    };
    expect(
      toAuditPage({
        events: [
          { ...event, category: "user" },
          { ...event, seq: 2, category: "future" },
        ],
        page: 1,
        pageSize: 50,
        total: 2,
      }).events.map((e) => e.seq),
    ).toEqual([1]);
  });
});

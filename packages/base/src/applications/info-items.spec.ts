import { describe, expect, it } from "@jest/globals";

import { infoRequestsFrom, outstandingItems } from "./info-items";

const at = (m: number) => new Date(Date.UTC(2026, 10, 28, 3, m));
const paolo = { actor_id: "u-paolo", actor_name: "Paolo Tan" };

describe("infoRequestsFrom", () => {
  it("pairs each requested document with its receipt and keeps the rest outstanding", () => {
    const lines = infoRequestsFrom([
      {
        ...paolo,
        at: at(0),
        action: "info_requested",
        detail: { items: ["bank_statements_3m", "payslips_3m"] },
      },
      { ...paolo, at: at(5), action: "info_received", detail: { items: ["bank_statements_3m"] } },
      { ...paolo, at: at(6), action: "decided", detail: {} },
    ]);
    expect(lines).toEqual([
      expect.objectContaining({ item: "bank_statements_3m", receivedAt: at(5).toISOString() }),
      expect.objectContaining({ item: "payslips_3m", receivedAt: null }),
    ]);
    expect(outstandingItems(lines)).toEqual(["payslips_3m"]);
  });

  it("ignores unknown items", () => {
    expect(
      infoRequestsFrom([
        { ...paolo, at: at(0), action: "info_requested", detail: { items: ["fax"] } },
      ]),
    ).toEqual([]);
  });
});

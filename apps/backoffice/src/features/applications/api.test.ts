import { describe, expect, it } from "vitest";

import { toApplicationDetail } from "./api";
import { joelReferred, mariaBooked, mariaBureauDown } from "./mock-data";

describe("toApplicationDetail", () => {
  it("maps the API shape, keeping money as decimal strings", () => {
    const detail = toApplicationDetail(joelReferred);
    expect(detail).toMatchObject({
      reference: "APP-1002",
      amount: "200000.00",
      productVersion: 6,
      termsVersion: "v3.2",
      decision: { score: 610, grade: "C", ruleSetVersion: 1 },
    });
    expect(detail.history.map((e) => [e.action, e.outcome, e.reasonCodes])).toEqual([
      ["submitted", null, []],
      ["decided", "referred", ["REF_GREY_ZONE", "REF_THIN_FILE"]],
    ]);
  });

  it("drops unavailable sources it does not know", () => {
    const dto = {
      ...mariaBureauDown,
      decision: { ...mariaBureauDown.decision, unavailable: ["bureau", "fraud"] },
    };
    expect(toApplicationDetail(dto).decision.unavailable).toEqual(["bureau"]);
  });

  it("keeps the agreement and booking, and notes each history step", () => {
    const detail = toApplicationDetail(mariaBooked);
    expect(detail.status).toBe("booked");
    expect(detail.agreement?.disclosure.totalRepayable).toBe("193200.00");
    expect(detail.booking).toMatchObject({ coreAccountNumber: "LN-00000001" });
    expect(detail.history.map((e) => [e.action, e.note])).toEqual([
      ["submitted", null],
      ["decided", null],
      ["sent_for_signature", null],
      ["signed", "ENV-000001"],
      ["booked", "LN-00000001"],
    ]);
    expect(detail.history[2]).toMatchObject({
      actor: null,
      automatic: true,
      delivery: { channel: "email", to: "maria.santos@example.test" },
    });
    expect(detail.history[3]).toMatchObject({ actor: null, signer: "Maria Santos" });
  });

  it("drops history actions it does not know", () => {
    const dto = {
      ...mariaBooked,
      history: [...mariaBooked.history, { ...mariaBooked.history[0]!, action: "archived" }],
    };
    expect(toApplicationDetail(dto).history).toHaveLength(5);
  });
});

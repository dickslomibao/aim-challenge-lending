import { describe, expect, it } from "vitest";

import { summarizeRoles } from "./filter";
import { mockRoles, mockUsers } from "./mock-data";

describe("summarizeRoles", () => {
  it("counts approvers and lists their limits ascending", () => {
    const approver = summarizeRoles(mockRoles, mockUsers).find((r) => r.key === "approver");
    expect(approver?.userCount).toBe(2);
    expect(approver?.approvalLimits).toEqual(["100000.00", "1000000.00"]);
  });

  it("has no limits for roles without approvers", () => {
    const officer = summarizeRoles(mockRoles, mockUsers).find((r) => r.key === "loanOfficer");
    expect(officer?.approvalLimits).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import { emptyFilters, filterUsers, summarizeRoles } from "./filter";
import { mockRoles, mockUsers } from "./mock-data";

const names = (users: { name: string }[]) => users.map((u) => u.name);

describe("filterUsers", () => {
  it("returns everyone with empty filters", () => {
    expect(filterUsers(mockUsers, emptyFilters)).toHaveLength(mockUsers.length);
  });

  it("searches name and email, case-insensitive", () => {
    expect(names(filterUsers(mockUsers, { query: "RINA", role: "all" }))).toEqual(["Rina Aquino"]);
    expect(names(filterUsers(mockUsers, { query: "ben.ocampo@", role: "all" }))).toEqual([
      "Ben Ocampo",
    ]);
  });

  it("filters by role", () => {
    expect(names(filterUsers(mockUsers, { query: "", role: "approver" }))).toEqual([
      "Ben Ocampo",
      "Rina Aquino",
    ]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterUsers(mockUsers, { query: "rina", role: "opsMaker" })).toEqual([]);
  });
});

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

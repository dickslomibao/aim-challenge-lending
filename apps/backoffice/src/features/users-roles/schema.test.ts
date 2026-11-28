import { describe, expect, it } from "vitest";

import {
  makeUserFormSchema,
  MAX_APPROVAL_LIMIT,
  userFormSchema,
  type UserFormInput,
} from "./schema";

const valid: UserFormInput = {
  name: "Rina Aquino",
  email: "rina.aquino@whitebank.test",
  role: "approver",
  approvalLimit: "1000000",
  status: "active",
};

function errorFor(input: UserFormInput, path: string) {
  const result = userFormSchema.safeParse(input);
  return result.success ? undefined : result.error.issues.find((i) => i.path[0] === path)?.message;
}

describe("userFormSchema", () => {
  it("accepts a valid approver", () => {
    expect(userFormSchema.parse(valid).approvalLimit).toBe("1000000");
  });

  it.each([null, "0", "10000000.01", "abc"])("rejects approver limit %s", (approvalLimit) => {
    expect(errorFor({ ...valid, approvalLimit }, "approvalLimit")).toBe("limitRange");
  });

  it("accepts the maximum limit", () => {
    const max = String(MAX_APPROVAL_LIMIT);
    expect(userFormSchema.safeParse({ ...valid, approvalLimit: max }).success).toBe(true);
    // Centavos are kept exactly, never rounded.
    expect(userFormSchema.parse({ ...valid, approvalLimit: "100000.50" }).approvalLimit).toBe(
      "100000.50",
    );
  });

  it("drops the limit for roles other than approver", () => {
    const parsed = userFormSchema.parse({ ...valid, role: "loanOfficer", approvalLimit: "50000" });
    expect(parsed.approvalLimit).toBeNull();
  });

  it("requires a name", () => {
    expect(errorFor({ ...valid, name: "   " }, "name")).toBe("nameRequired");
  });

  it("requires a valid email", () => {
    expect(errorFor({ ...valid, email: "not-an-email" }, "email")).toBe("emailInvalid");
  });

  it("requires a limit for any role that grants approve, not only 'approver'", () => {
    const schema = makeUserFormSchema(["approver", "tenantAdmin"]);
    const result = schema.safeParse({ ...valid, role: "tenantAdmin", approvalLimit: null });
    expect(result.success).toBe(false);
  });
});

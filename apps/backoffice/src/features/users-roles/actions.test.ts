import { afterEach, describe, expect, it, vi } from "vitest";

import { inviteUser, setUserStatus, updateUser } from "./actions";
import type { UserFormValues } from "./schema";
import { installFakeApi } from "./test-api";

const values: UserFormValues = {
  name: "Ana Cruz",
  email: "ana.cruz@whitebank.test",
  role: "approver",
  approvalLimit: "250000.50",
  status: "active",
};

afterEach(() => vi.unstubAllGlobals());

describe("user actions (through the /api proxy)", () => {
  it("invites with roleKey and a decimal-string limit", async () => {
    const api = installFakeApi();
    await expect(inviteUser(values)).resolves.toEqual({ ok: true });
    expect(api.calls.at(-1)).toEqual({
      method: "POST",
      path: "/users",
      body: {
        name: "Ana Cruz",
        email: "ana.cruz@whitebank.test",
        roleKey: "approver",
        approvalLimit: "250000.50",
      },
    });
  });

  it("updates and sets status with PATCH", async () => {
    const api = installFakeApi();
    await updateUser("u-ben", { ...values, name: "Ben O." });
    expect(api.calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: "/users/u-ben",
      body: { name: "Ben O.", status: "active" },
    });
    await setUserStatus("u-ben", "inactive");
    expect(api.calls.at(-1)).toEqual({
      method: "PATCH",
      path: "/users/u-ben/status",
      body: { status: "inactive" },
    });
  });

  it("maps validation errors to form fields", async () => {
    const api = installFakeApi();
    api.failNext({
      status: 400,
      code: "validation",
      errors: [
        { field: "approvalLimit", code: "limit_required" },
        { field: "roleKey", code: "role_unknown" },
      ],
    });
    await expect(inviteUser(values)).resolves.toEqual({
      ok: false,
      reason: "validation",
      fieldErrors: [
        { field: "approvalLimit", key: "limitRange" },
        { field: "role", key: "roleRequired" },
      ],
    });
  });

  it("maps a taken email to the email field", async () => {
    const api = installFakeApi();
    api.failNext({ status: 409, code: "email_taken" });
    await expect(inviteUser(values)).resolves.toMatchObject({
      ok: false,
      reason: "conflict",
      fieldErrors: [{ field: "email", key: "emailTaken" }],
    });
  });

  it("reports forbidden and rule conflicts", async () => {
    const api = installFakeApi();
    api.failNext({ status: 403, code: "forbidden" });
    await expect(setUserStatus("u-ben", "inactive")).resolves.toEqual({
      ok: false,
      reason: "forbidden",
    });
    api.failNext({ status: 409, code: "last_admin" });
    await expect(setUserStatus("u-leo", "inactive")).resolves.toEqual({
      ok: false,
      reason: "conflict",
      code: "last_admin",
    });
  });
});

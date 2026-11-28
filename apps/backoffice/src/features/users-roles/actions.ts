import { apiClient, jsonBody } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";

import type { UserDto } from "./api";
import type { UserFormErrorKey, UserFormValues } from "./schema";
import type { ActionResult, UserStatus } from "./types";

/** API field error codes → form error message keys. */
const fieldErrorKeys: Record<string, UserFormErrorKey> = {
  name_required: "nameRequired",
  name_too_long: "nameTooLong",
  email_invalid: "emailInvalid",
  role_required: "roleRequired",
  role_unknown: "roleRequired",
  limit_required: "limitRange",
  limit_range: "limitRange",
  limit_format: "limitRange",
};
const formFields = new Set(["name", "email", "role", "approvalLimit"]);

/** Form values → API body. The API takes the role as `roleKey` and money as a decimal string. */
const toBody = (values: UserFormValues) => ({
  name: values.name,
  email: values.email,
  roleKey: values.role,
  // Sent exactly as held: an unchanged limit is the same string, so the API keeps its row.
  approvalLimit: values.approvalLimit,
});

/** Runs a mutation and maps API problems to an ActionResult the UI can show. */
async function run(call: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await call();
    return { ok: true };
  } catch (error) {
    if (!isApiError(error)) return { ok: false, reason: "unknown" };
    if (error.code === "validation") {
      const fieldErrors = error.errors
        .map(({ field, code }) => ({
          field: field === "roleKey" ? "role" : field,
          key: fieldErrorKeys[code],
        }))
        .filter(
          (e): e is { field: "name" | "email" | "role" | "approvalLimit"; key: UserFormErrorKey } =>
            formFields.has(e.field) && !!e.key,
        );
      return { ok: false, reason: "validation", fieldErrors };
    }
    if (error.code === "email_taken") {
      return {
        ok: false,
        reason: "conflict",
        code: error.code,
        fieldErrors: [{ field: "email", key: "emailTaken" }],
      };
    }
    if (error.status === 403) return { ok: false, reason: "forbidden" };
    if (error.status === 409) return { ok: false, reason: "conflict", code: error.code };
    return { ok: false, reason: "unknown" };
  }
}

export const inviteUser = (values: UserFormValues) =>
  run(() => apiClient<UserDto>("/users", { method: "POST", body: jsonBody(toBody(values)) }));

export const updateUser = (id: string, values: UserFormValues) =>
  run(() =>
    apiClient<UserDto>(`/users/${id}`, {
      method: "PATCH",
      body: jsonBody({ ...toBody(values), status: values.status }),
    }),
  );

export const setUserStatus = (id: string, status: UserStatus) =>
  run(() =>
    apiClient<UserDto>(`/users/${id}/status`, { method: "PATCH", body: jsonBody({ status }) }),
  );

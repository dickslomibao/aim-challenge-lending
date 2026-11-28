import { z } from "zod";

import { isAmountInRange } from "@/lib/money/money";
import { roleKeys, userStatuses } from "./types";

/** Highest approval limit the form accepts (PHP). The API remains the authority. */
export const MAX_APPROVAL_LIMIT = 10_000_000;

/**
 * Safety default only, used before the role list loads: the seeded approver template. Callers
 * who manage users always receive the role list (GET /roles allows users.manage).
 */
export const DEFAULT_LIMIT_ROLES: readonly string[] = ["approver"];

/**
 * Invite / edit user form. A limit is required for roles that grant `application.approve`
 * (passed in from the roles query), not by role name. Error messages are message keys under
 * `usersRoles.form.errors`. The limit stays a decimal string (ADR-003 R5).
 */
export function makeUserFormSchema(limitRoles: readonly string[] = DEFAULT_LIMIT_ROLES) {
  const needsLimit = (role: string) => limitRoles.includes(role);
  return (
    z
      .object({
        name: z.string().trim().min(1, "nameRequired").max(120, "nameTooLong"),
        email: z.string().trim().email("emailInvalid"),
        role: z.enum(roleKeys, { error: "roleRequired" }),
        approvalLimit: z.string().nullable(),
        status: z.enum(userStatuses),
      })
      .superRefine((value, ctx) => {
        if (!needsLimit(value.role)) return;
        if (!isAmountInRange(value.approvalLimit, 1, MAX_APPROVAL_LIMIT)) {
          ctx.addIssue({ code: "custom", path: ["approvalLimit"], message: "limitRange" });
        }
      })
      // Only roles that approve carry a limit: drop it for every other role.
      .transform((value) => ({
        ...value,
        approvalLimit: needsLimit(value.role) ? value.approvalLimit : null,
      }))
  );
}

export const userFormSchema = makeUserFormSchema();

export type UserFormInput = z.input<typeof userFormSchema>;
export type UserFormValues = z.output<typeof userFormSchema>;

export const userFormErrorKeys = [
  "emailTaken",
  "nameRequired",
  "nameTooLong",
  "emailInvalid",
  "roleRequired",
  "limitRange",
] as const;
export type UserFormErrorKey = (typeof userFormErrorKeys)[number];

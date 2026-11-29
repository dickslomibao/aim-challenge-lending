/** UI shapes for users and roles. api.ts maps the API DTOs (packages/base) into these. */
export const roleKeys = [
  "loanOfficer",
  "approver",
  "opsMaker",
  "opsChecker",
  "tenantAdmin",
  "complianceAuditor",
] as const;
export type RoleKey = (typeof roleKeys)[number];

export const userStatuses = ["active", "inactive"] as const;
export type UserStatus = (typeof userStatuses)[number];

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: RoleKey;
  /** Approval authority in PHP as a decimal string, e.g. "1000000.00". Only approvers have one. */
  approvalLimit: string | null;
  status: UserStatus;
};

/**
 * Permission catalog keys (mirrors the `permissions` table). Defined in code: tenants can
 * combine them into roles but cannot create new ones.
 * `<area>.view` = read only; any other action changes data (level "manage").
 */
export const permissionKeys = [
  "application.create",
  "application.view",
  "referral.review",
  "terms.recommend",
  "application.approve",
  "booking.create",
  "booking.check",
  "users.view",
  "users.manage",
  "roles.view",
  "roles.manage",
  "permissions.view",
  "products.view",
  "decisioning.view",
  "simulators.manage",
  "reports.view",
  "audit.view",
] as const;
export type PermissionKey = (typeof permissionKeys)[number];

export const permissionAreas = [
  "applications",
  "booking",
  "products",
  "decisioning",
  "simulators",
  "access",
  "reports",
  "audit",
] as const;
export type PermissionArea = (typeof permissionAreas)[number];
export type PermissionLevel = "view" | "manage";

export type Permission = { key: PermissionKey; area: PermissionArea; level: PermissionLevel };

/** Message id for a permission key: "users.view" -> "users_view" (dots would nest in messages). */
export type PermissionMessageId<K extends PermissionKey = PermissionKey> =
  K extends `${infer A}.${infer B}` ? `${A}_${B}` : never;
export const permissionMessageId = <K extends PermissionKey>(key: K) =>
  key.replace(".", "_") as PermissionMessageId<K>;

export type Role = {
  key: RoleKey;
  permissions: PermissionKey[];
};

/** Every mutation resolves to this; failures carry what the UI needs to explain them. */
export type ActionResult =
  | { ok: true }
  | {
      ok: false;
      reason: "forbidden" | "validation" | "conflict" | "unknown";
      /** API problem code, e.g. self_deactivation, last_admin, email_taken. */
      code?: string;
      fieldErrors?: {
        field: "name" | "email" | "role" | "approvalLimit";
        key: import("./schema").UserFormErrorKey;
      }[];
    };

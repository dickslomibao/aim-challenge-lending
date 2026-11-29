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

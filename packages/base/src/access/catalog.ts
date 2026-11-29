/**
 * Permission catalog (ADR-003 R4, docs/ERD.md). Defined in code: each key needs code that
 * enforces it, so tenants can combine keys into roles but cannot invent new ones.
 * `<area>.view` = read only (level "view"); anything else changes data (level "manage").
 */
export const PERMISSIONS = [
  {
    key: "application.create",
    area: "applications",
    level: "manage",
    title: "Create applications",
    description: "Start and submit loan applications.",
  },
  {
    key: "application.view",
    area: "applications",
    level: "view",
    title: "View applications",
    description: "See loan applications, their decisions and activity history.",
  },
  {
    key: "referral.review",
    area: "applications",
    level: "manage",
    title: "Review referred cases",
    description: "Open referred cases and request information.",
  },
  {
    key: "terms.recommend",
    area: "applications",
    level: "manage",
    title: "Recommend amount and terms",
    description: "Propose amount, tenor and pricing with a reason code.",
  },
  {
    key: "application.approve",
    area: "applications",
    level: "manage",
    title: "Approve within their limit",
    description: "Approve, decline or counter-offer up to their authority limit.",
  },
  {
    key: "booking.create",
    area: "booking",
    level: "manage",
    title: "Book loans in core",
    description: "Book an approved loan in core banking (maker).",
  },
  {
    key: "booking.check",
    area: "booking",
    level: "manage",
    title: "Check bookings",
    description: "Check and release a booking made by someone else (checker).",
  },
  {
    key: "users.view",
    area: "access",
    level: "view",
    title: "View users",
    description: "See users, their roles and authority limits.",
  },
  {
    key: "users.manage",
    area: "access",
    level: "manage",
    title: "Manage users",
    description: "Invite, edit and deactivate users; assign roles and limits.",
  },
  {
    key: "roles.view",
    area: "access",
    level: "view",
    title: "View roles",
    description: "See roles and what each one can do.",
  },
  {
    key: "roles.manage",
    area: "access",
    level: "manage",
    title: "Manage roles",
    description: "Create, rename and change roles. Used once the role editor exists.",
  },
  {
    key: "permissions.view",
    area: "access",
    level: "view",
    title: "View permissions",
    description: "See the permission catalog.",
  },
  {
    key: "products.view",
    area: "products",
    level: "view",
    title: "View products",
    description: "See loan products, their terms and interest rates.",
  },
  {
    key: "decisioning.view",
    area: "decisioning",
    level: "view",
    title: "View decisioning",
    description: "See the decision rules, scoring model and reason codes.",
  },
  {
    key: "simulators.manage",
    area: "simulators",
    level: "manage",
    title: "Switch simulated services",
    description: "Switch simulated external services between working, outage and timeout.",
  },
  {
    key: "reports.view",
    area: "reports",
    level: "view",
    title: "View reports",
    description: "See reports and dashboards.",
  },
  {
    key: "audit.view",
    area: "audit",
    level: "view",
    title: "View audit log",
    description:
      "Search the audit log of every user, system and configuration action, and verify it.",
  },
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

/** Permission keys with a meaning in this module. */
export const P = {
  usersView: "users.view",
  usersManage: "users.manage",
  rolesView: "roles.view",
  permissionsView: "permissions.view",
  /** Holding this means the user needs an authority limit. */
  approve: "application.approve",
} as const satisfies Record<string, PermissionKey>;

/** Highest authority limit accepted, in PHP. */
export const MAX_AUTHORITY_LIMIT = "10000000";

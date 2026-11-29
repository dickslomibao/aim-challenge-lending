import type { Permission, Role, StaffUser } from "./types";

/**
 * Seeded demo data (MVP scope): the F1/F2 cast plus the tenant administrator from PRD 4.1.
 * Test fixtures in the shape of the UI types; the app loads real data from the API.
 */
export const mockUsers: StaffUser[] = [
  {
    id: "u-paolo",
    name: "Paolo Tan",
    email: "paolo.tan@whitebank.test",
    role: "loanOfficer",
    approvalLimit: null,
    status: "active",
  },
  {
    id: "u-ben",
    name: "Ben Ocampo",
    email: "ben.ocampo@whitebank.test",
    role: "approver",
    approvalLimit: "100000.00",
    status: "active",
  },
  {
    id: "u-rina",
    name: "Rina Aquino",
    email: "rina.aquino@whitebank.test",
    role: "approver",
    approvalLimit: "1000000.00",
    status: "active",
  },
  {
    id: "u-marco",
    name: "Marco Bautista",
    email: "marco.bautista@whitebank.test",
    role: "opsMaker",
    approvalLimit: null,
    status: "active",
  },
  {
    id: "u-lara",
    name: "Lara Gomez",
    email: "lara.gomez@whitebank.test",
    role: "opsChecker",
    approvalLimit: null,
    status: "active",
  },
  {
    id: "u-leo",
    name: "Leo Santiago",
    email: "leo.santiago@whitebank.test",
    role: "tenantAdmin",
    approvalLimit: null,
    status: "active",
  },
];

/** Mirrors the seeded `role_permissions` rows in the ERD. */
export const mockRoles: Role[] = [
  {
    key: "loanOfficer",
    permissions: [
      "application.create",
      "application.view",
      "referral.review",
      "terms.recommend",
      "products.view",
    ],
  },
  {
    key: "approver",
    permissions: ["application.view", "referral.review", "application.approve", "reports.view"],
  },
  { key: "opsMaker", permissions: ["application.view", "booking.create"] },
  { key: "opsChecker", permissions: ["application.view", "booking.check"] },
  {
    key: "tenantAdmin",
    permissions: [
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
    ],
  },
  {
    key: "complianceAuditor",
    permissions: [
      "audit.view",
      "application.view",
      "users.view",
      "roles.view",
      "permissions.view",
      "products.view",
      "decisioning.view",
      "reports.view",
    ],
  },
];

/** Mirrors the seeded `permissions` catalog in the ERD. */
export const mockPermissions: Permission[] = [
  { key: "application.create", area: "applications", level: "manage" },
  { key: "application.view", area: "applications", level: "view" },
  { key: "referral.review", area: "applications", level: "manage" },
  { key: "terms.recommend", area: "applications", level: "manage" },
  { key: "application.approve", area: "applications", level: "manage" },
  { key: "booking.create", area: "booking", level: "manage" },
  { key: "booking.check", area: "booking", level: "manage" },
  { key: "users.view", area: "access", level: "view" },
  { key: "users.manage", area: "access", level: "manage" },
  { key: "roles.view", area: "access", level: "view" },
  { key: "roles.manage", area: "access", level: "manage" },
  { key: "permissions.view", area: "access", level: "view" },
  { key: "products.view", area: "products", level: "view" },
  { key: "decisioning.view", area: "decisioning", level: "view" },
  { key: "simulators.manage", area: "simulators", level: "manage" },
  { key: "reports.view", area: "reports", level: "view" },
  { key: "audit.view", area: "audit", level: "view" },
];

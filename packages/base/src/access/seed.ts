import type { DataSource } from "typeorm";

import { PERMISSIONS } from "./catalog";
import { defaultPassword, hashPassword } from "./password";

/** Fixed IDs so tests, demo links and the sign-in page's account list stay stable. */
export const SEED = {
  tenant: "00000000-0000-4000-8000-000000000001",
  users: {
    paolo: "10000000-0000-4000-8000-000000000001",
    ben: "10000000-0000-4000-8000-000000000002",
    rina: "10000000-0000-4000-8000-000000000003",
    marco: "10000000-0000-4000-8000-000000000004",
    lara: "10000000-0000-4000-8000-000000000005",
    leo: "10000000-0000-4000-8000-000000000006",
    diane: "10000000-0000-4000-8000-000000000007",
  },
  roles: {
    loanOfficer: "20000000-0000-4000-8000-000000000001",
    approver: "20000000-0000-4000-8000-000000000002",
    opsMaker: "20000000-0000-4000-8000-000000000003",
    opsChecker: "20000000-0000-4000-8000-000000000004",
    tenantAdmin: "20000000-0000-4000-8000-000000000005",
    complianceAuditor: "20000000-0000-4000-8000-000000000006",
  },
} as const;

/** Seeded role templates and their permission keys (also used by package tests). */
export const SEED_ROLES = [
  {
    key: "loanOfficer",
    name: "Loan officer",
    description: "Prepares applications and reviews referred cases.",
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
    name: "Approver",
    description: "Decides referred cases within their approval limit.",
    permissions: ["application.view", "referral.review", "application.approve", "reports.view"],
  },
  {
    key: "opsMaker",
    name: "Loan operations",
    description: "Books approved loans in core and starts disbursement.",
    permissions: ["application.view", "booking.create"],
  },
  {
    key: "opsChecker",
    name: "Loan operations supervisor",
    description: "Checks and releases bookings made by loan operations.",
    permissions: ["application.view", "booking.check"],
  },
  {
    key: "tenantAdmin",
    name: "Tenant administrator",
    description: "Manages users, roles and the bank’s settings.",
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
    name: "Compliance / audit",
    description: "Reads every screen and searches the audit log; changes nothing.",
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
] as const;

const users = [
  {
    id: SEED.users.paolo,
    name: "Paolo Tan",
    email: "paolo.tan@whitebank.test",
    role: "loanOfficer",
    limit: null,
  },
  {
    id: SEED.users.ben,
    name: "Ben Ocampo",
    email: "ben.ocampo@whitebank.test",
    role: "approver",
    limit: "100000.00",
  },
  {
    id: SEED.users.rina,
    name: "Rina Aquino",
    email: "rina.aquino@whitebank.test",
    role: "approver",
    limit: "1000000.00",
  },
  {
    id: SEED.users.marco,
    name: "Marco Bautista",
    email: "marco.bautista@whitebank.test",
    role: "opsMaker",
    limit: null,
  },
  {
    id: SEED.users.lara,
    name: "Lara Gomez",
    email: "lara.gomez@whitebank.test",
    role: "opsChecker",
    limit: null,
  },
  {
    id: SEED.users.leo,
    name: "Leo Santiago",
    email: "leo.santiago@whitebank.test",
    role: "tenantAdmin",
    limit: null,
  },
  {
    id: SEED.users.diane,
    name: "Diane Yu",
    email: "diane.yu@whitebank.test",
    role: "complianceAuditor",
    limit: null,
  },
] as const;

/**
 * Idempotent: inserts what is missing and refreshes catalog text; never overwrites users,
 * role assignments or limits that were changed through the app.
 */
export async function seedAccess(db: DataSource): Promise<void> {
  await db.transaction(async (q) => {
    await q.query(
      `INSERT INTO tenants (id, name) VALUES ($1, 'WhiteBank') ON CONFLICT (id) DO NOTHING`,
      [SEED.tenant],
    );

    for (const p of PERMISSIONS) {
      await q.query(
        `INSERT INTO permissions (key, title, area, level, description) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (key) DO UPDATE SET title = EXCLUDED.title, area = EXCLUDED.area,
           level = EXCLUDED.level, description = EXCLUDED.description`,
        [p.key, p.title, p.area, p.level, p.description],
      );
    }

    for (const role of SEED_ROLES) {
      const id = SEED.roles[role.key];
      await q.query(
        `INSERT INTO roles (id, tenant_id, key, name, description, is_template) VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (id) DO NOTHING`,
        [id, SEED.tenant, role.key, role.name, role.description],
      );
      for (const key of role.permissions) {
        await q.query(
          `INSERT INTO role_permissions (role_id, permission_key) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, key],
        );
      }
    }

    // Users first (limits reference Leo as their creator), then roles and limits for new rows only.
    const fresh = new Set<string>();
    for (const user of users) {
      const inserted: unknown[] = await q.query(
        `INSERT INTO users (id, tenant_id, full_name, email, password_hash) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING RETURNING id`,
        [user.id, SEED.tenant, user.name, user.email, await hashPassword(defaultPassword())],
      );
      if (inserted.length > 0) fresh.add(user.id); // already seeded rows keep app changes
    }
    for (const user of users) {
      if (!fresh.has(user.id)) continue;
      await q.query(
        `INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES ($1, $2, NULL)`,
        [user.id, SEED.roles[user.role]],
      );
      if (user.limit) {
        await q.query(
          `INSERT INTO authority_limits (tenant_id, user_id, max_amount, created_by) VALUES ($1, $2, $3, $4)`,
          [SEED.tenant, user.id, user.limit, SEED.users.leo],
        );
      }
    }
  });
}

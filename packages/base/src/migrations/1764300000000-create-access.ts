import type { MigrationInterface, QueryRunner } from "typeorm";

/** Users, roles, permissions and authority limits (see docs/ERD.md). */
export class CreateAccess1764300000000 implements MigrationInterface {
  name = "CreateAccess1764300000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS citext`);
    await q.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await q.query(`
      CREATE TABLE tenants (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        currency char(3) NOT NULL DEFAULT 'PHP',
        locale text NOT NULL DEFAULT 'en',
        timezone text NOT NULL DEFAULT 'Asia/Manila',
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id),
        full_name text NOT NULL,
        email citext NOT NULL,
        status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        last_sign_in_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT users_tenant_email_unique UNIQUE (tenant_id, email)
      )`);
    await q.query(`
      CREATE TABLE roles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id),
        key text NOT NULL,
        name text NOT NULL,
        description text NOT NULL,
        is_template boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT roles_tenant_key_unique UNIQUE (tenant_id, key)
      )`);
    await q.query(`
      CREATE TABLE permissions (
        key text PRIMARY KEY,
        title text NOT NULL,
        area text NOT NULL,
        level text NOT NULL CHECK (level IN ('view', 'manage')),
        description text NOT NULL
      )`);
    await q.query(`
      CREATE TABLE role_permissions (
        role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        permission_key text NOT NULL REFERENCES permissions(key),
        PRIMARY KEY (role_id, permission_key)
      )`);
    await q.query(`
      CREATE TABLE user_roles (
        user_id uuid NOT NULL REFERENCES users(id),
        role_id uuid NOT NULL REFERENCES roles(id),
        assigned_by uuid REFERENCES users(id),
        assigned_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, role_id),
        -- MVP: one role per user. Drop this constraint to allow several.
        CONSTRAINT user_roles_one_role UNIQUE (user_id)
      )`);
    await q.query(`
      CREATE TABLE authority_limits (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id),
        user_id uuid NOT NULL REFERENCES users(id),
        max_amount numeric(15,2) NOT NULL CHECK (max_amount > 0),
        currency char(3) NOT NULL DEFAULT 'PHP',
        effective_from timestamptz NOT NULL DEFAULT now(),
        effective_to timestamptz,
        created_by uuid REFERENCES users(id),
        CHECK (effective_to IS NULL OR effective_to >= effective_from)
      )`);
    // At most one current limit per user.
    await q.query(
      `CREATE UNIQUE INDEX authority_limits_one_current ON authority_limits (user_id) WHERE effective_to IS NULL`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of [
      "authority_limits",
      "user_roles",
      "role_permissions",
      "permissions",
      "roles",
      "users",
      "tenants",
    ]) {
      await q.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}

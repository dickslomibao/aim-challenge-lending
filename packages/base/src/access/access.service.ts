import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { InjectDataSource } from "@nestjs/typeorm";
import {
  problems,
  type Principal,
  type PrincipalLookup,
  type PrincipalResolver,
  type ProblemFieldError,
} from "@whitebank/core";
import Decimal from "decimal.js";
import { DataSource, EntityManager, IsNull, QueryFailedError } from "typeorm";

import { MAX_AUTHORITY_LIMIT, P } from "./catalog";
import type {
  InviteUserDto,
  LoginView,
  MeView,
  PermissionView,
  RoleView,
  UpdateUserDto,
  UserView,
} from "./dto/user.dto";
import {
  AuthorityLimitEntity,
  PermissionEntity,
  RoleEntity,
  RolePermissionEntity,
  UserEntity,
  UserRoleEntity,
  type UserStatus,
} from "./entities";
import { defaultPassword, hashPassword, verifyPassword } from "./password";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNIQUE_VIOLATION = "23505";

type UserRow = {
  id: string;
  tenant_id: string;
  full_name: string;
  email: string;
  status: UserStatus;
  role_key: string;
  max_amount: string | null;
};

/** Users, roles, permissions and authority limits. Permissions are data (docs/ERD.md). */
@Injectable()
export class AccessService implements PrincipalResolver {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly jwt: JwtService,
  ) {}

  // ---- identity ---------------------------------------------------------------------------

  /** Email + password → signed session token (ADR-003 R3). Same answer for unknown email. */
  async login(email: string, password: string): Promise<LoginView> {
    const user = await this.db
      .getRepository(UserEntity)
      .createQueryBuilder("u")
      .addSelect("u.passwordHash")
      .where("u.email = :email", { email })
      .getOne();
    // Hash anyway when the email is unknown, so timing does not reveal which part was wrong.
    const ok = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash()));
    if (!user || !ok) throw problems.invalidCredentials();
    if (user.status !== "active") throw problems.userInactive();

    await this.db.getRepository(UserEntity).update(user.id, { lastSignInAt: new Date() });
    const token = await this.jwt.signAsync({
      sub: user.id,
      tid: user.tenantId,
    });
    const { exp } = this.jwt.decode<{ exp: number }>(token);
    const lookup = await this.lookup(user.id);
    if (lookup.status !== "active") throw problems.userInactive();
    return {
      token,
      expiresAt: new Date(exp * 1000).toISOString(),
      user: await this.me(lookup.principal),
    };
  }

  /** Session token → caller. Invalid or expired tokens count as unknown (401). */
  async resolve(token: string): Promise<PrincipalLookup> {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      return await this.lookup(sub);
    } catch {
      return { status: "unknown" };
    }
  }

  private dummy?: Promise<string>;
  private dummyHash() {
    return (this.dummy ??= hashPassword("not-a-real-password"));
  }

  private async lookup(userId: string): Promise<PrincipalLookup> {
    if (!UUID.test(userId)) return { status: "unknown" };
    const row = await this.userRow(this.db.manager, userId);
    if (!row) return { status: "unknown" };
    if (row.status !== "active") return { status: "inactive" };
    const principal: Principal = {
      id: row.id,
      tenantId: row.tenant_id,
      name: row.full_name,
      email: row.email,
      roleKey: row.role_key,
      permissions: await this.permissionsOfUser(this.db.manager, row.id),
    };
    return { status: "active", principal };
  }

  /** The caller, with their current authority limit (spec "Current user"). */
  async me(principal: Principal): Promise<MeView> {
    const { id, name, email, roleKey, permissions } = principal;
    const [limit] = await this.db.query<{ max_amount: string }[]>(
      `SELECT max_amount::text AS max_amount FROM authority_limits
        WHERE user_id = $1 AND effective_to IS NULL`,
      [id],
    );
    return { id, name, email, roleKey, permissions, authorityLimit: limit?.max_amount ?? null };
  }

  // ---- reads ------------------------------------------------------------------------------

  async listUsers(tenantId: string): Promise<UserView[]> {
    const rows: UserRow[] = await this.db.query(
      `${this.userSelect} WHERE u.tenant_id = $1 ORDER BY u.created_at, u.full_name`,
      [tenantId],
    );
    return rows.map(toUserView);
  }

  async listRoles(tenantId: string): Promise<RoleView[]> {
    const roles = await this.db
      .getRepository(RoleEntity)
      .find({ where: { tenantId }, order: { createdAt: "ASC", name: "ASC" } });
    const grants = await this.db.getRepository(RolePermissionEntity).find();
    const catalogOrder = (await this.listPermissions()).map((p) => p.key);
    return roles.map((role) => ({
      key: role.key,
      name: role.name,
      description: role.description,
      isTemplate: role.isTemplate,
      permissions: grants
        .filter((g) => g.roleId === role.id)
        .map((g) => g.permissionKey)
        .sort((a, b) => catalogOrder.indexOf(a) - catalogOrder.indexOf(b)),
    }));
  }

  async listPermissions(): Promise<PermissionView[]> {
    const rows = await this.db.getRepository(PermissionEntity).find();
    const order = [
      "applications",
      "booking",
      "products",
      "decisioning",
      "simulators",
      "access",
      "reports",
    ];
    return rows
      .map(({ key, title, area, level, description }) => ({
        key,
        title,
        area,
        level,
        description,
      }))
      .sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area));
  }

  // ---- writes -----------------------------------------------------------------------------

  async invite(actor: Principal, dto: InviteUserDto): Promise<UserView> {
    return this.db.transaction(async (tx) => {
      await this.lockTenant(tx, actor.tenantId);
      const role = await this.roleByKey(tx, actor.tenantId, dto.roleKey);
      const needsLimit = await this.roleGrants(tx, role.id, P.approve);
      const limit = this.checkLimit(needsLimit, dto.approvalLimit ?? null);

      const passwordHash = await hashPassword(defaultPassword());
      const user = await this.saveUnique(() =>
        tx.getRepository(UserEntity).save({
          tenantId: actor.tenantId,
          fullName: dto.name,
          email: dto.email,
          status: "active",
          // Invited users start with the default password (ADR-003 R3).
          passwordHash,
        }),
      );
      await tx
        .getRepository(UserRoleEntity)
        .insert({ userId: user.id, roleId: role.id, assignedBy: actor.id });
      if (limit) await this.openLimit(tx, actor, user.id, limit);
      // Notification (deferred, PRD LND-NTF-002): dispatch the invite email here, after the
      // transaction commits, through a NotificationSender port (packages/contracts) with a
      // simulated adapter. Not in the MVP: invited users sign in with the default password.
      return toUserView((await this.userRow(tx, user.id))!);
    });
  }

  async update(actor: Principal, id: string, dto: UpdateUserDto): Promise<UserView> {
    return this.db.transaction(async (tx) => {
      await this.lockTenant(tx, actor.tenantId);
      const current = await this.userInTenant(tx, actor.tenantId, id);
      const nextRole = dto.roleKey
        ? await this.roleByKey(tx, actor.tenantId, dto.roleKey)
        : await this.roleOfUser(tx, id);
      const nextStatus = dto.status ?? current.status;

      if (id === actor.id && nextStatus === "inactive")
        throw problems.conflict("self_deactivation", "You cannot deactivate yourself.");
      await this.guardLastAdmin(tx, actor.tenantId, id, nextRole.id, nextStatus);

      const needsLimit = await this.roleGrants(tx, nextRole.id, P.approve);
      const requested = dto.approvalLimit !== undefined ? dto.approvalLimit : current.max_amount;
      const limit = this.checkLimit(needsLimit, needsLimit ? requested : null);

      await this.saveUnique(() =>
        tx.getRepository(UserEntity).update(id, {
          ...(dto.name !== undefined ? { fullName: dto.name } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          status: nextStatus,
        }),
      );

      if (nextRole.key !== current.role_key) {
        await tx.getRepository(UserRoleEntity).delete({ userId: id });
        await tx
          .getRepository(UserRoleEntity)
          .insert({ userId: id, roleId: nextRole.id, assignedBy: actor.id });
      }

      // Effective-dated limits: close the current row and open a new one when the value changes.
      const changed =
        (limit ?? null) !== null
          ? current.max_amount === null || !new Decimal(current.max_amount).eq(limit!)
          : current.max_amount !== null;
      if (changed) {
        await this.closeLimit(tx, id);
        if (limit) await this.openLimit(tx, actor, id, limit);
      }
      return toUserView((await this.userRow(tx, id))!);
    });
  }

  setStatus(actor: Principal, id: string, status: UserStatus): Promise<UserView> {
    return this.update(actor, id, { status });
  }

  // ---- rules ------------------------------------------------------------------------------

  /** Roles that approve need a limit from ₱1 to MAX; others have none. Returns the fixed-2 string. */
  private checkLimit(needsLimit: boolean, raw: string | null): string | null {
    if (!needsLimit) return null;
    const error = (code: string): ProblemFieldError[] => [{ field: "approvalLimit", code }];
    if (raw === null || raw === undefined || raw === "")
      throw problems.validation(error("limit_required"));
    const value = new Decimal(raw);
    if (value.lt(1) || value.gt(MAX_AUTHORITY_LIMIT))
      throw problems.validation(error("limit_range"));
    return value.toFixed(2);
  }

  /** The last active holder of users.manage keeps it and stays active. */
  private async guardLastAdmin(
    tx: EntityManager,
    tenantId: string,
    userId: string,
    nextRoleId: string,
    nextStatus: UserStatus,
  ) {
    const holdsNow = (await this.permissionsOfUser(tx, userId)).includes(P.usersManage);
    if (!holdsNow) return;
    const keepsIt =
      nextStatus === "active" && (await this.roleGrants(tx, nextRoleId, P.usersManage));
    if (keepsIt) return;
    const [{ count }] = await tx.query<{ count: number }[]>(
      `SELECT count(*)::int AS count FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN role_permissions rp ON rp.role_id = ur.role_id AND rp.permission_key = $3
        WHERE u.tenant_id = $1 AND u.status = 'active' AND u.id <> $2`,
      [tenantId, userId, P.usersManage],
    );
    if (count === 0)
      throw problems.conflict(
        "last_admin",
        "At least one active user must be able to manage users.",
      );
  }

  // ---- helpers ----------------------------------------------------------------------------

  /**
   * Serializes user writes within a tenant for the rest of the transaction, so concurrent edits
   * cannot both pass the last-admin check or both open a "current" authority limit.
   */
  private async lockTenant(tx: EntityManager, tenantId: string) {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [tenantId]);
  }

  private readonly userSelect = `
    SELECT u.id, u.tenant_id, u.full_name, u.email, u.status, r.key AS role_key, al.max_amount
      FROM users u
      JOIN user_roles ur ON ur.user_id = u.id
      JOIN roles r ON r.id = ur.role_id
      LEFT JOIN authority_limits al ON al.user_id = u.id AND al.effective_to IS NULL`;

  private async userRow(m: EntityManager, id: string): Promise<UserRow | undefined> {
    const rows: UserRow[] = await m.query(`${this.userSelect} WHERE u.id = $1`, [id]);
    return rows[0];
  }

  private async userInTenant(m: EntityManager, tenantId: string, id: string): Promise<UserRow> {
    const row = UUID.test(id) ? await this.userRow(m, id) : undefined;
    if (!row || row.tenant_id !== tenantId) throw problems.notFound("User");
    return row;
  }

  private async permissionsOfUser(m: EntityManager, userId: string): Promise<string[]> {
    const rows: { permission_key: string }[] = await m.query(
      `SELECT rp.permission_key FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id WHERE ur.user_id = $1 ORDER BY 1`,
      [userId],
    );
    return rows.map((r) => r.permission_key);
  }

  private async roleByKey(m: EntityManager, tenantId: string, key: string): Promise<RoleEntity> {
    const role = await m.getRepository(RoleEntity).findOne({ where: { tenantId, key } });
    if (!role) throw problems.validation([{ field: "roleKey", code: "role_unknown" }]);
    return role;
  }

  private async roleOfUser(m: EntityManager, userId: string): Promise<RoleEntity> {
    const link = await m.getRepository(UserRoleEntity).findOneByOrFail({ userId });
    return m.getRepository(RoleEntity).findOneByOrFail({ id: link.roleId });
  }

  private async roleGrants(m: EntityManager, roleId: string, permission: string): Promise<boolean> {
    return m
      .getRepository(RolePermissionEntity)
      .exists({ where: { roleId, permissionKey: permission } });
  }

  private async closeLimit(m: EntityManager, userId: string) {
    await m
      .getRepository(AuthorityLimitEntity)
      .update({ userId, effectiveTo: IsNull() }, { effectiveTo: new Date() });
  }

  private async openLimit(m: EntityManager, actor: Principal, userId: string, amount: string) {
    await m.getRepository(AuthorityLimitEntity).insert({
      tenantId: actor.tenantId,
      userId,
      maxAmount: amount,
      currency: "PHP",
      effectiveFrom: new Date(),
      effectiveTo: null,
      createdBy: actor.id,
    });
  }

  /** Maps the unique (tenant, email) violation to a 409. */
  private async saveUnique<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      const code = (error as QueryFailedError & { driverError?: { code?: string } }).driverError
        ?.code;
      if (error instanceof QueryFailedError && code === UNIQUE_VIOLATION) {
        throw problems.conflict("email_taken", "A user with this email already exists.");
      }
      throw error;
    }
  }
}

function toUserView(row: UserRow): UserView {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    roleKey: row.role_key,
    approvalLimit: row.max_amount,
    status: row.status,
  };
}

import { Injectable, Logger } from "@nestjs/common";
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

import { AuditService, type AuditEntry } from "../audit/audit.service";
import { likePattern, readPaging, type PageOf } from "../common/paging";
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
    private readonly audit: AuditService,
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
    // Refusals for an existing account are audited; unknown emails have no bank to file them under.
    const signIn = (
      action: "sign_in.succeeded" | "sign_in.refused",
      reason?: string,
    ): AuditEntry => ({
      tenantId: user!.tenantId,
      actorId: user!.id,
      category: "sign_in",
      action,
      entity: { type: "user", id: user!.id, label: user!.fullName },
      detail: reason ? { reason } : {},
    });
    if (!user) throw problems.invalidCredentials();
    if (!ok) {
      this.recordRefusal(signIn("sign_in.refused", "wrong_password"));
      throw problems.invalidCredentials();
    }
    if (user.status !== "active") {
      this.recordRefusal(signIn("sign_in.refused", "inactive"));
      throw problems.userInactive();
    }

    await this.db.transaction(async (q) => {
      await q.getRepository(UserEntity).update(user.id, { lastSignInAt: new Date() });
      await this.audit.record(q, signIn("sign_in.succeeded"));
    });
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

  private readonly log = new Logger(AccessService.name);

  /**
   * Records a refused sign-in without waiting for it: an unknown email writes nothing, so waiting
   * would make refusals for real accounts slower and reveal which emails exist (ADR-003 R3). A
   * refusal changes nothing else, so there is no transaction to share; a failed write is logged
   * and the caller still gets the same 401.
   */
  private recordRefusal(entry: AuditEntry): void {
    void this.audit.recordAlone(entry).catch((error: unknown) => {
      this.log.warn(`Could not audit a refused sign-in: ${String(error)}`);
    });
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

  /**
   * One page of the bank's users with the total (spec "Paged users list"): by text in the name or
   * email, role and status.
   */
  async listUsersPage(tenantId: string, query: Record<string, unknown>): Promise<PageOf<UserView>> {
    const errors: ProblemFieldError[] = [];
    const text = (key: string) => {
      const v = query[key];
      return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
    };
    const search = text("q");
    if (search && search.length > 100) errors.push({ field: "q", code: "search_too_long" });
    const role = text("role");
    if (role && !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(role))
      errors.push({ field: "role", code: "role_invalid" });
    const status = text("status");
    if (status && status !== "active" && status !== "inactive")
      errors.push({ field: "status", code: "status_invalid" });
    const { page, pageSize } = readPaging(query, 10, errors);
    if (errors.length) throw problems.validation(errors);
    const filter = `WHERE u.tenant_id = $1
        AND ($2::text IS NULL OR u.full_name ILIKE $2 OR u.email ILIKE $2)
        AND ($3::text IS NULL OR r.key = $3)
        AND ($4::text IS NULL OR u.status = $4)`;
    const params = [tenantId, search ? likePattern(search) : null, role, status];
    const [rows, [{ total }]] = await Promise.all([
      this.db.query<UserRow[]>(
        `${this.userSelect} ${filter} ORDER BY u.created_at, u.full_name LIMIT $5 OFFSET $6`,
        [...params, pageSize, (page - 1) * pageSize],
      ),
      this.db.query<{ total: number }[]>(
        `SELECT count(*)::int AS total FROM (${this.userSelect} ${filter}) x`,
        params,
      ),
    ]);
    return { items: rows.map(toUserView), total, page, pageSize };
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
      "audit",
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
      const created = (await this.userRow(tx, user.id))!;
      await this.recordUserChanges(tx, actor, null, created);
      // Notification (deferred, PRD LND-NTF-002): dispatch the invite email here, after the
      // transaction commits, through a NotificationSender port (packages/contracts) with a
      // simulated adapter. Not in the MVP: invited users sign in with the default password.
      return toUserView(created);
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
      const updated = (await this.userRow(tx, id))!;
      await this.recordUserChanges(tx, actor, current, updated);
      return toUserView(updated);
    });
  }

  setStatus(actor: Principal, id: string, status: UserStatus): Promise<UserView> {
    return this.update(actor, id, { status });
  }

  /**
   * Audits a user change (AGENTS.md › Audit log): `user.invited` for a new user, otherwise one
   * event per changed field with its value before and after; nothing when nothing changed.
   */
  private async recordUserChanges(
    tx: EntityManager,
    actor: Principal,
    before: UserRow | null,
    after: UserRow,
  ): Promise<void> {
    const entity = { type: "user", id: after.id, label: after.full_name };
    const write = (action: string, detail: Record<string, unknown>) =>
      this.audit.record(tx, {
        tenantId: actor.tenantId,
        actorId: actor.id,
        category: "user",
        action,
        entity,
        detail,
      });
    if (!before) {
      await write("user.invited", {
        after: {
          name: after.full_name,
          email: after.email,
          role: after.role_key,
          limit: after.max_amount,
        },
      });
      return;
    }
    const changes: [string, string, unknown, unknown][] = [
      ["user.renamed", "name", before.full_name, after.full_name],
      ["user.email_changed", "email", before.email, after.email],
      ["user.role_changed", "role", before.role_key, after.role_key],
      ["user.limit_changed", "limit", before.max_amount, after.max_amount],
    ];
    for (const [action, field, was, now] of changes)
      if (was !== now) await write(action, { before: { [field]: was }, after: { [field]: now } });
    if (before.status !== after.status)
      await write(after.status === "inactive" ? "user.deactivated" : "user.reactivated", {
        before: { status: before.status },
        after: { status: after.status },
      });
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

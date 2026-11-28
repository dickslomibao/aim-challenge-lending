import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

/** numeric(15,2) stays a string end to end (ADR-003 R5). */
const decimal = { from: (v: string | null) => v, to: (v: string | null) => v };

@Entity("tenants")
export class TenantEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("text") name!: string;
  @Column({ type: "char", length: 3, default: "PHP" }) currency!: string;
  @Column("text", { default: "en" }) locale!: string;
  @Column("text", { default: "Asia/Manila" }) timezone!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}

export type UserStatus = "active" | "inactive";

@Entity("users")
export class UserEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "tenant_id" }) tenantId!: string;
  @Column("text", { name: "full_name" }) fullName!: string;
  @Column("citext") email!: string;
  /** scrypt hash (access/password.ts); never selected into responses. */
  @Column("text", { name: "password_hash", select: false })
  passwordHash!: string;
  @Column("text", { default: "active" }) status!: UserStatus;
  @Column("timestamptz", { name: "last_sign_in_at", nullable: true })
  lastSignInAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}

@Entity("roles")
export class RoleEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "tenant_id" }) tenantId!: string;
  @Column("text") key!: string;
  @Column("text") name!: string;
  @Column("text") description!: string;
  @Column("boolean", { name: "is_template", default: true })
  isTemplate!: boolean;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}

@Entity("permissions")
export class PermissionEntity {
  @PrimaryColumn("text") key!: string;
  @Column("text") title!: string;
  @Column("text") area!: string;
  @Column("text") level!: "view" | "manage";
  @Column("text") description!: string;
}

@Entity("role_permissions")
export class RolePermissionEntity {
  @PrimaryColumn("uuid", { name: "role_id" }) roleId!: string;
  @PrimaryColumn("text", { name: "permission_key" }) permissionKey!: string;
}

@Entity("user_roles")
export class UserRoleEntity {
  @PrimaryColumn("uuid", { name: "user_id" }) userId!: string;
  @PrimaryColumn("uuid", { name: "role_id" }) roleId!: string;
  @Column("uuid", { name: "assigned_by", nullable: true }) assignedBy!: string | null;
  @CreateDateColumn({ name: "assigned_at", type: "timestamptz" })
  assignedAt!: Date;
}

@Entity("authority_limits")
export class AuthorityLimitEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "tenant_id" }) tenantId!: string;
  @Column("uuid", { name: "user_id" }) userId!: string;
  @Column("numeric", {
    name: "max_amount",
    precision: 15,
    scale: 2,
    transformer: decimal,
  })
  maxAmount!: string;
  @Column({ type: "char", length: 3, default: "PHP" }) currency!: string;
  @Column("timestamptz", { name: "effective_from" }) effectiveFrom!: Date;
  @Column("timestamptz", { name: "effective_to", nullable: true })
  effectiveTo!: Date | null;
  @Column("uuid", { name: "created_by", nullable: true }) createdBy!: string | null;
}

export const accessEntities = [
  TenantEntity,
  UserEntity,
  RoleEntity,
  PermissionEntity,
  RolePermissionEntity,
  UserRoleEntity,
  AuthorityLimitEntity,
];

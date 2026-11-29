import { toSearchParams, type ListView } from "@/lib/table/list-view";

import type { Permission, Role, RoleKey, StaffUser, UserStatus } from "./types";

/** Shapes returned by the API (packages/base access DTOs). Amounts are decimal strings. */
export type UserDto = {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  approvalLimit: string | null;
  status: UserStatus;
};
export type RoleDto = {
  key: string;
  name: string;
  description: string;
  isTemplate: boolean;
  permissions: string[];
};
export type PermissionDto = {
  key: string;
  title: string;
  area: string;
  level: "view" | "manage";
  description: string;
};

/** One query-key factory for the feature (ADR-002 R3). */
/** The users list's filters kept in the URL (spec "View in the URL"). */
export const userFilterKeys = ["role", "status"] as const;
export type UsersView = ListView<(typeof userFilterKeys)[number]>;
export type UsersPageDto = { items: UserDto[]; total: number; page: number; pageSize: number };
/** `/users?…` for the view; page and page size are always sent (the paged form). */
export const usersPagePath = (view: UsersView) =>
  `/users?${toSearchParams({ ...view }).toString()}`;

export const usersRolesKeys = {
  all: ["users-roles"] as const,
  users: () => [...usersRolesKeys.all, "users"] as const,
  usersPage: (view: UsersView) => [...usersRolesKeys.all, "users", "page", view] as const,
  roles: () => [...usersRolesKeys.all, "roles"] as const,
  permissions: () => [...usersRolesKeys.all, "permissions"] as const,
};

/** Keeps the API's decimal string as is (ADR-003 R5). */
export const toStaffUser = (dto: UserDto): StaffUser => ({
  id: dto.id,
  name: dto.name,
  email: dto.email,
  role: dto.roleKey as RoleKey,
  approvalLimit: dto.approvalLimit,
  status: dto.status,
});

export const toRole = (dto: RoleDto): Role => ({
  key: dto.key as RoleKey,
  permissions: dto.permissions as Role["permissions"],
});

export const toPermission = (dto: PermissionDto): Permission => ({
  key: dto.key as Permission["key"],
  area: dto.area as Permission["area"],
  level: dto.level,
});

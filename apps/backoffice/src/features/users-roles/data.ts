import "server-only";

import { apiFetch } from "@/lib/api/server";

import {
  toPermission,
  toRole,
  toStaffUser,
  type PermissionDto,
  type RoleDto,
  type UserDto,
  type UsersPageDto,
  type UsersView,
  usersPagePath,
} from "./api";
import type { Permission, Role, StaffUser } from "./types";

/** Server-side loaders used by the page to prefetch (ADR-002 R1). */
export async function getUsers(): Promise<StaffUser[]> {
  return (await apiFetch<UserDto[]>("/users")).map(toStaffUser);
}

export async function getUsersPage(view: UsersView) {
  const page = await apiFetch<UsersPageDto>(usersPagePath(view));
  return { ...page, items: page.items.map(toStaffUser) };
}

export async function getRoles(): Promise<Role[]> {
  return (await apiFetch<RoleDto[]>("/roles")).map(toRole);
}

export async function getPermissions(): Promise<Permission[]> {
  return (await apiFetch<PermissionDto[]>("/permissions")).map(toPermission);
}

import { queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import {
  toPermission,
  toRole,
  toStaffUser,
  usersRolesKeys,
  type PermissionDto,
  type RoleDto,
  type UserDto,
} from "./api";

/** Browser-side queries through the /api proxy. Same keys the page prefetches with. */
export const usersQuery = queryOptions({
  queryKey: usersRolesKeys.users(),
  queryFn: async () => (await apiClient<UserDto[]>("/users")).map(toStaffUser),
});

export const rolesQuery = queryOptions({
  queryKey: usersRolesKeys.roles(),
  queryFn: async () => (await apiClient<RoleDto[]>("/roles")).map(toRole),
});

export const permissionsQuery = queryOptions({
  queryKey: usersRolesKeys.permissions(),
  queryFn: async () => (await apiClient<PermissionDto[]>("/permissions")).map(toPermission),
});

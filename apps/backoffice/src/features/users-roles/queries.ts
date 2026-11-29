import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import {
  toPermission,
  toRole,
  toStaffUser,
  usersPagePath,
  usersRolesKeys,
  type PermissionDto,
  type RoleDto,
  type UserDto,
  type UsersPageDto,
  type UsersView,
} from "./api";

/** Browser-side queries through the /api proxy. Same keys the page prefetches with. */
export const usersQuery = queryOptions({
  queryKey: usersRolesKeys.users(),
  queryFn: async () => (await apiClient<UserDto[]>("/users")).map(toStaffUser),
});

/** One page of users for the view in the URL (spec "Server paging"). */
export const usersPageQuery = (view: UsersView) =>
  queryOptions({
    queryKey: usersRolesKeys.usersPage(view),
    queryFn: async () => {
      const page = await apiClient<UsersPageDto>(usersPagePath(view));
      return { ...page, items: page.items.map(toStaffUser) };
    },
    placeholderData: keepPreviousData,
  });

export const rolesQuery = queryOptions({
  queryKey: usersRolesKeys.roles(),
  queryFn: async () => (await apiClient<RoleDto[]>("/roles")).map(toRole),
});

export const permissionsQuery = queryOptions({
  queryKey: usersRolesKeys.permissions(),
  queryFn: async () => (await apiClient<PermissionDto[]>("/permissions")).map(toPermission),
});

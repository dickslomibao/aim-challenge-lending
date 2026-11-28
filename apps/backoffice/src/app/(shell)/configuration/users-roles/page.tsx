import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { usersRolesKeys } from "@/features/users-roles/api";
import { UsersRolesView } from "@/features/users-roles/components/users-roles-view";
import { getPermissions, getRoles, getUsers } from "@/features/users-roles/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("usersRoles");
  return { title: t("title") };
}

/**
 * Prefetches on the server with the caller's identity, then hydrates the client cache
 * (ADR-002 R1). Only loads what the caller may see; the view shows "no access" otherwise.
 */
export default async function UsersRolesPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();

  if (can(session, "users.view")) {
    await Promise.all([
      queryClient.prefetchQuery({ queryKey: usersRolesKeys.users(), queryFn: getUsers }),
      can(session, "roles.view") || can(session, "users.manage")
        ? queryClient.prefetchQuery({ queryKey: usersRolesKeys.roles(), queryFn: getRoles })
        : null,
      can(session, "permissions.view")
        ? queryClient.prefetchQuery({
            queryKey: usersRolesKeys.permissions(),
            queryFn: getPermissions,
          })
        : null,
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <UsersRolesView />
    </HydrationBoundary>
  );
}

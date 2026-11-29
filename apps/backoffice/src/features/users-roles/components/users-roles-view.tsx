"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { LockIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@whitebank/ui/components/badge";
import { Button } from "@whitebank/ui/components/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@whitebank/ui/components/tabs";

import { PageHeader } from "@/components/page-header";
import { useCan } from "@/lib/session/provider";

import { inviteUser, setUserStatus, updateUser } from "../actions";
import { useListParams } from "@/lib/table/use-list-params";
import { userFilterKeys, usersRolesKeys } from "../api";
import { summarizeRoles } from "../filter";
import { permissionsQuery, rolesQuery, usersPageQuery, usersQuery } from "../queries";
import type { UserFormValues } from "../schema";
import type { ActionResult, StaffUser } from "../types";
import { PermissionsMatrix } from "./permissions-matrix";
import { RolesList } from "./roles-list";
import { UserSheet, type UserSheetState } from "./user-sheet";
import { UsersTable } from "./users-table";

const conflictCodes = ["self_deactivation", "last_admin"] as const;

/** Configuration › Users and roles. Data from TanStack Query (prefetched by the page). */
export function UsersRolesView() {
  const canView = useCan("users.view");
  if (!canView) return <NoAccess />;
  return <UsersRolesContent />;
}

function UsersRolesContent() {
  const t = useTranslations("usersRoles");
  const queryClient = useQueryClient();
  const canManage = useCan("users.manage");
  const canViewRoles = useCan("roles.view");
  const canViewPermissions = useCan("permissions.view");

  // The users table pages on the server for the view in the URL; the full list feeds the role
  // summaries on the Roles tab.
  const params = useListParams(userFilterKeys);
  const page = useQuery(usersPageQuery(params.view));
  const users = useQuery({ ...usersQuery, enabled: canViewRoles });
  // Managers need the role list to assign roles, even without the Roles tab (roles.view).
  const roles = useQuery({ ...rolesQuery, enabled: canViewRoles || canManage });
  const permissions = useQuery({ ...permissionsQuery, enabled: canViewPermissions });

  const [sheet, setSheet] = useState<UserSheetState>(null);

  const allUsers = useMemo(() => users.data ?? [], [users.data]);
  const roleSummaries = useMemo(
    () => summarizeRoles(roles.data ?? [], allUsers),
    [roles.data, allUsers],
  );
  // Roles that need a limit: those granting application.approve (not a role name).
  const limitRoles = useMemo(
    () =>
      roles.data
        ? roles.data.filter((r) => r.permissions.includes("application.approve")).map((r) => r.key)
        : undefined,
    [roles.data],
  );

  /** Shared outcome handling: refresh on success, explain failures. */
  function settle(result: ActionResult, success: string) {
    if (result.ok) {
      toast.success(success);
      void queryClient.invalidateQueries({ queryKey: usersRolesKeys.all });
      return;
    }
    if (result.reason === "forbidden") toast.error(t("toast.forbidden"));
    else if (
      result.reason === "conflict" &&
      conflictCodes.includes(result.code as (typeof conflictCodes)[number])
    )
      toast.error(t(`toast.${result.code as (typeof conflictCodes)[number]}`));
    else if (
      result.reason !== "validation" &&
      !(result.reason === "conflict" && result.fieldErrors)
    )
      toast.error(t("toast.failed"));
  }

  const save = useMutation({
    mutationFn: ({
      values,
      state,
    }: {
      values: UserFormValues;
      state: Exclude<UserSheetState, null>;
    }) => (state.mode === "edit" ? updateUser(state.user.id, values) : inviteUser(values)),
    onSuccess: (result, { values, state }) => {
      settle(
        result,
        state.mode === "edit"
          ? t("toast.saved", { name: values.name })
          : t("toast.invited", { name: values.name }),
      );
      if (result.ok) setSheet(null);
    },
  });

  const toggle = useMutation({
    mutationFn: (user: StaffUser) =>
      setUserStatus(user.id, user.status === "active" ? "inactive" : "active"),
    onSuccess: (result, user) =>
      settle(
        result,
        user.status === "active"
          ? t("toast.deactivated", { name: user.name })
          : t("toast.activated", { name: user.name }),
      ),
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canManage ? (
            <Button onClick={() => setSheet({ mode: "invite" })}>
              <UserPlusIcon />
              {t("invite")}
            </Button>
          ) : null
        }
      />

      <Tabs defaultValue="users" className="gap-4">
        <TabsList>
          <TabsTrigger value="users">
            {t("tabs.users")}
            <Badge variant="secondary" className="ml-1 tabular-nums">
              {allUsers.length}
            </Badge>
          </TabsTrigger>
          {canViewRoles ? <TabsTrigger value="roles">{t("tabs.roles")}</TabsTrigger> : null}
          {canViewPermissions ? (
            <TabsTrigger value="permissions">{t("tabs.permissions")}</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="users">
          {page.isError ? (
            <LoadError onRetry={() => page.refetch()} />
          ) : (
            <UsersTable
              users={page.data?.items ?? []}
              total={page.data?.total ?? 0}
              loading={page.isPending}
              params={params}
              canManage={canManage}
              onEdit={(user) => setSheet({ mode: "edit", user })}
              onToggleStatus={(user) => toggle.mutate(user)}
            />
          )}
        </TabsContent>

        {canViewRoles ? (
          <TabsContent value="roles">
            <RolesList roles={roleSummaries} permissions={permissions.data ?? []} />
          </TabsContent>
        ) : null}

        {canViewPermissions ? (
          <TabsContent value="permissions">
            <PermissionsMatrix permissions={permissions.data ?? []} />
          </TabsContent>
        ) : null}
      </Tabs>

      {canManage ? (
        <UserSheet
          state={sheet}
          onOpenChange={(open) => !open && setSheet(null)}
          onSubmit={(values, state) => save.mutateAsync({ values, state })}
          limitRoles={limitRoles}
        />
      ) : null}
    </div>
  );
}

function NoAccess() {
  const t = useTranslations("usersRoles");
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={t("title")} />
      <div
        role="status"
        className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
      >
        <LockIcon className="size-8 text-muted-foreground" aria-hidden />
        <p className="font-medium">{t("noAccess.title")}</p>
        <p className="text-sm text-muted-foreground">{t("noAccess.description")}</p>
      </div>
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("usersRoles");
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
    >
      <p className="font-medium">{t("loadError.title")}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t("loadError.retry")}
      </Button>
    </div>
  );
}

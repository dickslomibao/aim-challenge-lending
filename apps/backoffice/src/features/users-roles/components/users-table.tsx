"use client";

import { useTranslations } from "next-intl";
import { MoreHorizontalIcon, SearchXIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@whitebank/ui/components/avatar";
import { Badge } from "@whitebank/ui/components/badge";
import { Button } from "@whitebank/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@whitebank/ui/components/dropdown-menu";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { userFilterKeys } from "../api";
import { roleKeys, userStatuses, type StaffUser } from "../types";
import { DataTablePagination } from "@/components/data-table-pagination";
import { ALL, FilterSelect, TableToolbar } from "@/components/table-toolbar";
import type { useListParams } from "@/lib/table/use-list-params";
import { usePeso } from "@/lib/money/format";

import { initials } from "./format";

export function UsersTable({
  users,
  total,
  params,
  onEdit,
  onToggleStatus,
  canManage,
  loading = false,
}: {
  /** One page from the server, already filtered. */
  users: StaffUser[];
  /** Matching users across every page. */
  total: number;
  /** The view in the URL (search, role, status, page). */
  params: ReturnType<typeof useListParams<(typeof userFilterKeys)[number]>>;
  /** Shows edit and status actions (UI hint; the API still checks, rule E7). */
  canManage: boolean;
  loading?: boolean;
  onEdit: (user: StaffUser) => void;
  onToggleStatus: (user: StaffUser) => void;
}) {
  const t = useTranslations("usersRoles");
  const tc = useTranslations("common");
  const peso = usePeso();
  const { view } = params;

  return (
    <div className="space-y-4">
      {/* List */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <TableToolbar
          search={params.search}
          onSearchChange={params.setSearch}
          placeholder={t("users.searchPlaceholder")}
          active={params.active}
          onClear={params.clear}
        >
          <FilterSelect
            label={t("users.columns.role")}
            value={view.role || ALL}
            onChange={(role) => params.setFilter("role", role)}
            options={roleKeys.map((key) => ({ value: key, label: t(`roles.${key}.name`) }))}
          />
          <FilterSelect
            label={t("users.columns.status")}
            value={view.status || ALL}
            onChange={(status) => params.setFilter("status", status)}
            options={userStatuses.map((s) => ({ value: s, label: t(`status.${s}`) }))}
          />
        </TableToolbar>
        {loading && users.length === 0 ? (
          <div className="space-y-3 p-4" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <SearchXIcon className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">{t("users.empty.title")}</p>
            <p className="text-sm text-muted-foreground">{t("users.empty.description")}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={params.clear}>
              {t("users.empty.clear")}
            </Button>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{t("users.columns.user")}</TableHead>
                {/* Narrow screens: role, limit and status move under the name. */}
                <TableHead className="hidden sm:table-cell">{t("users.columns.role")}</TableHead>
                <TableHead className="hidden text-right md:table-cell">
                  {t("users.columns.approvalLimit")}
                </TableHead>
                <TableHead className="hidden sm:table-cell">{t("users.columns.status")}</TableHead>
                {canManage ? (
                  <TableHead className="w-12">
                    <span className="sr-only">{tc("actions")}</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow
                  key={user.id}
                  data-testid={`user-row-${user.id}`}
                  className={canManage ? "cursor-pointer" : undefined}
                  onClick={canManage ? () => onEdit(user) : undefined}
                >
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback className="bg-secondary text-xs font-semibold">
                          {initials(user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        {/* The name is the keyboard target for opening the user. */}
                        {canManage ? (
                          <button
                            type="button"
                            className="block truncate text-left font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                            onClick={(event) => {
                              event.stopPropagation();
                              onEdit(user);
                            }}
                          >
                            {user.name}
                          </button>
                        ) : (
                          <p className="truncate font-medium">{user.name}</p>
                        )}
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">
                          <Badge variant="outline">{t(`roles.${user.role}.name`)}</Badge>
                          {user.approvalLimit !== null ? (
                            <span className="text-xs tabular-nums">{peso(user.approvalLimit)}</span>
                          ) : null}
                          {user.status === "inactive" ? (
                            <Badge className="bg-muted text-muted-foreground">
                              {t("status.inactive")}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant="outline">{t(`roles.${user.role}.name`)}</Badge>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">
                    {user.approvalLimit !== null ? (
                      peso(user.approvalLimit)
                    ) : (
                      <span className="text-muted-foreground">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">{tc("noLimit")}</span>
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge
                      className={
                        user.status === "active"
                          ? "bg-success-soft text-success"
                          : "bg-muted text-muted-foreground"
                      }
                    >
                      {t(`status.${user.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell onClick={(event) => event.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("users.rowActions.open", { name: user.name })}
                          >
                            <MoreHorizontalIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => onEdit(user)}>
                            {t("users.rowActions.edit")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant={user.status === "active" ? "destructive" : "default"}
                            onSelect={() => onToggleStatus(user)}
                          >
                            {user.status === "active"
                              ? t("users.rowActions.deactivate")
                              : t("users.rowActions.activate")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {users.length > 0 ? (
          <DataTablePagination
            page={view.page}
            pageSize={view.pageSize}
            total={total}
            onPageChange={params.setPage}
            onPageSizeChange={params.setPageSize}
          />
        ) : null}
      </div>
    </div>
  );
}

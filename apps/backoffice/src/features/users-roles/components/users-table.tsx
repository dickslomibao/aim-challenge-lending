"use client";

import { useTranslations } from "next-intl";
import { MoreHorizontalIcon, SearchIcon, SearchXIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@whitebank/ui/components/avatar";
import { Badge } from "@whitebank/ui/components/badge";
import { Button } from "@whitebank/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@whitebank/ui/components/dropdown-menu";
import { Input } from "@whitebank/ui/components/input";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { emptyFilters, type UserFilters } from "../filter";
import { roleKeys, type RoleKey, type StaffUser } from "../types";
import { usePeso } from "@/lib/money/format";

import { initials } from "./format";

export function UsersTable({
  users,
  filters,
  onFiltersChange,
  onEdit,
  onToggleStatus,
  canManage,
  loading = false,
}: {
  /** Already filtered. */
  users: StaffUser[];
  /** Shows edit and status actions (UI hint; the API still checks, rule E7). */
  canManage: boolean;
  loading?: boolean;
  filters: UserFilters;
  onFiltersChange: (filters: UserFilters) => void;
  onEdit: (user: StaffUser) => void;
  onToggleStatus: (user: StaffUser) => void;
}) {
  const t = useTranslations("usersRoles");
  const tc = useTranslations("common");
  const peso = usePeso();

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative sm:max-w-xs sm:flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={filters.query}
            onChange={(event) => onFiltersChange({ ...filters, query: event.target.value })}
            placeholder={t("users.searchPlaceholder")}
            aria-label={t("users.searchLabel")}
            className="pl-8"
          />
        </div>
        <Select
          value={filters.role}
          onValueChange={(role) => onFiltersChange({ ...filters, role: role as RoleKey | "all" })}
        >
          <SelectTrigger className="w-full sm:w-56" aria-label={t("users.roleFilterLabel")}>
            {/* Explicit label so the server render is not blank before hydration. */}
            <SelectValue>
              {filters.role === "all" ? t("users.allRoles") : t(`roles.${filters.role}.name`)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("users.allRoles")}</SelectItem>
            {roleKeys.map((key) => (
              <SelectItem key={key} value={key}>
                {t(`roles.${key}.name`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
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
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => onFiltersChange(emptyFilters)}
            >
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
      </div>
    </div>
  );
}

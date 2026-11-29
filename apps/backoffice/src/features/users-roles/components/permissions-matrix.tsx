"use client";

import { useTranslations } from "next-intl";
import { Fragment } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { permissionAreas, permissionMessageId, type Permission } from "../types";
import { PermissionLevelBadge } from "./permission-level-badge";

/** Read-only catalog of permissions, grouped by area. Which role holds what is on the Roles tab. */
export function PermissionsMatrix({ permissions }: { permissions: Permission[] }) {
  const t = useTranslations("usersRoles");

  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-muted-foreground">{t("permissionsTab.intro")}</p>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">{t("permissionsTab.columns.permission")}</TableHead>
              <TableHead className="hidden sm:table-cell">
                {t("permissionsTab.columns.key")}
              </TableHead>
              <TableHead className="w-28">{t("permissionsTab.columns.level")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {permissionAreas.map((area) => {
              const rows = permissions.filter((p) => p.area === area);
              if (rows.length === 0) return null;
              return (
                <Fragment key={area}>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableCell
                      colSpan={3}
                      className="pl-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                    >
                      {t(`permissionAreas.${area}`)}
                    </TableCell>
                  </TableRow>
                  {rows.map((permission) => {
                    const id = permissionMessageId(permission.key);
                    return (
                      <TableRow
                        key={permission.key}
                        data-testid={`permission-row-${permission.key}`}
                      >
                        <TableCell className="pl-4 whitespace-normal">
                          <p className="font-medium">{t(`permissions.${id}.title`)}</p>
                          <p className="text-xs text-muted-foreground">
                            {t(`permissions.${id}.description`)}
                          </p>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <code className="font-mono text-xs text-muted-foreground">
                            {permission.key}
                          </code>
                        </TableCell>
                        <TableCell>
                          <PermissionLevelBadge level={permission.level} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">{t("permissionsTab.note")}</p>
    </div>
  );
}

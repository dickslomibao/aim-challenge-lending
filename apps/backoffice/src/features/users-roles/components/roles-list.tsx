"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@whitebank/ui/components/badge";

import type { RoleSummary } from "../filter";
import { permissionMessageId, type Permission } from "../types";
import { usePeso } from "@/lib/money/format";
import { PermissionLevelBadge } from "./permission-level-badge";

/** Read-only overview: one card per role, listing its permissions with their level. */
export function RolesList({
  roles,
  permissions,
}: {
  roles: RoleSummary[];
  permissions: Permission[];
}) {
  const t = useTranslations("usersRoles");
  const peso = usePeso();
  const levelOf = new Map(permissions.map((p) => [p.key, p.level]));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((role) => (
          <section
            key={role.key}
            aria-labelledby={`role-${role.key}`}
            data-testid={`role-card-${role.key}`}
            className="flex flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 id={`role-${role.key}`} className="font-semibold">
                  {t(`roles.${role.key}.name`)}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t(`roles.${role.key}.description`)}
                </p>
              </div>
              <Badge variant="secondary" className="shrink-0">
                {t("roleCard.users", { count: role.userCount })}
              </Badge>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t("roleCard.canDo")}
              </p>
              <ul className="space-y-1.5 text-sm">
                {role.permissions.map((key) => (
                  <li key={key} className="flex items-center justify-between gap-3">
                    <span>{t(`permissions.${permissionMessageId(key)}.title`)}</span>
                    <PermissionLevelBadge level={levelOf.get(key) ?? "manage"} />
                  </li>
                ))}
              </ul>
            </div>

            {role.approvalLimits.length > 0 ? (
              <div className="mt-auto space-y-2 border-t pt-4">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {t("roleCard.limits")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {role.approvalLimits.map((limit) => (
                    <Badge key={limit} variant="outline" className="tabular-nums">
                      {peso(limit)}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t("roleCard.fixedNote")}</p>
    </div>
  );
}

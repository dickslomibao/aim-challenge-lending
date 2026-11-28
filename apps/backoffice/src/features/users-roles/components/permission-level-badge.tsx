"use client";

import { useTranslations } from "next-intl";
import { EyeIcon, PencilIcon } from "lucide-react";

import { Badge } from "@whitebank/ui/components/badge";

import type { PermissionLevel } from "../types";

/** View = read only (info blue); Manage = changes data (gold). */
export function PermissionLevelBadge({ level }: { level: PermissionLevel }) {
  const t = useTranslations("usersRoles.permissionLevels");
  return (
    <Badge
      data-level={level}
      className={level === "view" ? "bg-info-soft text-info" : "bg-warning-soft text-warning"}
    >
      {level === "view" ? <EyeIcon aria-hidden /> : <PencilIcon aria-hidden />}
      {t(level)}
    </Badge>
  );
}

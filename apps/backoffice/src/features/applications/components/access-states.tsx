"use client";

import { useTranslations } from "next-intl";
import { LockIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";

/** Shown instead of applications when the caller lacks the permission (the API refuses too). */
export function NoAccess({ kind = "view" }: { kind?: "view" | "create" }) {
  const t = useTranslations(
    kind === "view" ? "applications.noAccess" : "applications.noCreateAccess",
  );
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
    >
      <LockIcon className="size-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("applications.loadError");
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
    >
      <p className="font-medium">{t("title")}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  );
}

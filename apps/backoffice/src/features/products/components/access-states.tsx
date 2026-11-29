"use client";

import { useTranslations } from "next-intl";
import { LockIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";

/** Shown instead of products when the caller lacks products.view (the API refuses too). */
export function NoProductAccess() {
  const t = useTranslations("products.noAccess");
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

export function ProductsLoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("products.loadError");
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

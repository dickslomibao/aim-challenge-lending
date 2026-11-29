"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeftIcon } from "lucide-react";

/** Rendered when the product page calls notFound() (the API answered 404 for the code). */
export default function ProductNotFound() {
  const t = useTranslations("products.detail");
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Link
        href="/configuration/products"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div
        role="status"
        className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
      >
        <p className="font-medium">{t("notFound.title")}</p>
        <p className="text-sm text-muted-foreground">{t("notFound.generic")}</p>
      </div>
    </div>
  );
}

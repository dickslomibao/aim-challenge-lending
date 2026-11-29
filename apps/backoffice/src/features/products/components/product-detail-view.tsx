"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ArrowLeftIcon, TriangleAlertIcon } from "lucide-react";

import { Badge } from "@whitebank/ui/components/badge";
import { Skeleton } from "@whitebank/ui/components/skeleton";

import { PageHeader } from "@/components/page-header";
import { usePeso } from "@/lib/money/format";
import { isApiError } from "@/lib/api/errors";
import { useCan } from "@/lib/session/provider";

import { productQuery } from "../queries";
import type { LoanProduct } from "../types";
import { NoProductAccess, ProductsLoadError } from "./access-states";
import { ProductRates } from "./product-rates";

/** Configuration › Products › one product, read-only: its terms and rates by risk grade. */
export function ProductDetailView({ code }: { code: string }) {
  const t = useTranslations("products");
  const canView = useCan("products.view");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Link
        href="/configuration/products"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        {t("detail.back")}
      </Link>
      {canView ? <ProductContent code={code} /> : <NoProductAccess />}
    </div>
  );
}

function ProductContent({ code }: { code: string }) {
  const t = useTranslations("products");
  // The shared browser retry skips 4xx, so a 404 shows at once and a 5xx is retried.
  const product = useQuery(productQuery(code));

  if (product.isError) {
    if (isApiError(product.error) && product.error.status === 404)
      return (
        <div
          role="status"
          className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
        >
          <p className="font-medium">{t("detail.notFound.title")}</p>
          <p className="text-sm text-muted-foreground">
            {t("detail.notFound.description", { code })}
          </p>
        </div>
      );
    return <ProductsLoadError onRetry={() => product.refetch()} />;
  }
  if (!product.data) return <Skeleton className="h-64 w-full" aria-busy />;
  return <ProductDetail product={product.data} />;
}

function ProductDetail({ product: p }: { product: LoanProduct }) {
  const t = useTranslations("products");
  const peso = usePeso();

  return (
    <>
      <PageHeader
        title={p.name}
        description={t("description")}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono">
              {p.code}
            </Badge>
            <Badge variant="secondary" className="bg-success-soft text-success">
              {t(`status.${p.status}`, { version: p.version })}
            </Badge>
          </div>
        }
      />

      {!p.coreAvailable ? (
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg border bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{t("coreUnavailableNote")}</p>
        </div>
      ) : null}

      <section
        aria-labelledby="terms-title"
        className="space-y-4 rounded-xl border bg-card shadow-xs p-5"
      >
        <h2 id="terms-title" className="font-semibold">
          {t("detail.terms")}
        </h2>
        <dl
          className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3"
          data-testid="product-terms"
        >
          <Term label={t("detail.core")}>
            <span className="font-mono text-sm">{p.coreProduct.code}</span>
            <span
              className={
                p.coreProduct.name
                  ? "block text-xs text-muted-foreground"
                  : "block text-xs text-warning"
              }
            >
              {p.coreProduct.name ?? (p.coreAvailable ? t("coreUnknown") : t("coreUnavailable"))}
            </span>
          </Term>
          <Term label={t("detail.security")}>{p.secured ? t("secured") : t("unsecured")}</Term>
          <Term label={t("detail.amount")}>
            <span className="tabular-nums">
              {t("amountRange", { min: peso(p.minAmount), max: peso(p.maxAmount) })}
            </span>
          </Term>
          <Term label={t("detail.autoApprove")}>
            <span className="tabular-nums" data-testid="auto-approve-limit">
              {peso(p.autoApproveMaxAmount)}
            </span>
            <span className="block text-xs text-muted-foreground">
              {t("detail.autoApproveHint")}
            </span>
          </Term>
          <Term label={t("detail.tenor")}>
            <span className="tabular-nums">
              {t("tenorRange", { min: p.minTenorMonths, max: p.maxTenorMonths })}
            </span>
          </Term>
          <Term label={t("detail.channels")}>
            <span className="flex flex-wrap gap-1">
              {p.channels.map((c) => (
                <Badge key={c} variant="outline">
                  {t(`channels.${c}`)}
                </Badge>
              ))}
            </span>
          </Term>
          <Term label={t("detail.version")}>
            <span className="tabular-nums">{t("detail.versionValue", { version: p.version })}</span>
          </Term>
        </dl>
      </section>

      <ProductRates product={p} />
    </>
  );
}

function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

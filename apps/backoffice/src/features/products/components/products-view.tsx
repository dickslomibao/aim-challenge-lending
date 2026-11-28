"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { InfoIcon } from "lucide-react";

import { Skeleton } from "@whitebank/ui/components/skeleton";

import { PageHeader } from "@/components/page-header";
import { useCan } from "@/lib/session/provider";

import { productsQuery } from "../queries";
import { NoProductAccess, ProductsLoadError } from "./access-states";
import { ProductsTable } from "./products-table";

/**
 * Configuration › Products, read-only in this release: the MVP uses seeded products
 * (challenge mechanics 2a). Creating and editing products (LND-PC-001) is deferred.
 */
export function ProductsView() {
  const t = useTranslations("products");
  const canView = useCan("products.view");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {canView ? <ProductsContent /> : <NoProductAccess />}
    </div>
  );
}

function ProductsContent() {
  const t = useTranslations("products");
  const products = useQuery(productsQuery);

  return (
    <>
      <div
        role="note"
        className="flex items-start gap-2 rounded-lg border bg-info-soft px-4 py-3 text-sm text-info"
      >
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{t("readOnlyNote")}</p>
      </div>

      {products.isError ? (
        <ProductsLoadError onRetry={() => products.refetch()} />
      ) : products.data ? (
        <ProductsTable products={products.data} />
      ) : (
        <Skeleton className="h-64 w-full" aria-busy />
      )}
    </>
  );
}

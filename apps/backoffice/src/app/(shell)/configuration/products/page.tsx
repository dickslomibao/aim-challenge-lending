import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { productsKeys } from "@/features/products/api";
import { ProductsView } from "@/features/products/components/products-view";
import { getProducts } from "@/features/products/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("products");
  return { title: t("title") };
}

/**
 * Prefetches with the caller's identity, then hydrates the client cache (ADR-002 R1). Only
 * loads products for callers with products.view; the view shows "no access" otherwise.
 */
export default async function ProductsPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "products.view"))
    await queryClient.prefetchQuery({ queryKey: productsKeys.list(), queryFn: getProducts });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProductsView />
    </HydrationBoundary>
  );
}

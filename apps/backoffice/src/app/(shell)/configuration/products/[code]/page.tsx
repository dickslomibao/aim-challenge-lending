import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { productsKeys } from "@/features/products/api";
import { ProductDetailView } from "@/features/products/components/product-detail-view";
import { getProduct } from "@/features/products/data";
import { isApiError } from "@/lib/api/errors";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("products");
  return { title: t("title") };
}

/** One product, read-only. An unknown code renders "not found" (the API answers 404). */
export default async function ProductPage({ params }: Props) {
  const { code } = await params;
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "products.view")) {
    try {
      await queryClient.fetchQuery({
        queryKey: productsKeys.detail(code),
        queryFn: () => getProduct(code),
      });
    } catch (error) {
      if (isApiError(error) && error.status === 404) notFound();
      // Other failures: the browser query shows its load-error state with a retry button.
    }
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProductDetailView code={code} />
    </HydrationBoundary>
  );
}

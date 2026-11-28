import { queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import { productsKeys, toLoanProduct, type ProductDto } from "./api";

/** Browser-side queries through the /api proxy. Same keys the pages prefetch with. */
export const productsQuery = queryOptions({
  queryKey: productsKeys.list(),
  queryFn: async () => (await apiClient<ProductDto[]>("/products")).map(toLoanProduct),
});

export const productQuery = (code: string) =>
  queryOptions({
    queryKey: productsKeys.detail(code),
    queryFn: async () =>
      toLoanProduct(await apiClient<ProductDto>(`/products/${encodeURIComponent(code)}`)),
  });

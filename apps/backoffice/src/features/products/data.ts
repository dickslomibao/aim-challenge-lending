import "server-only";

import { apiFetch } from "@/lib/api/server";

import { toLoanProduct, type ProductDto } from "./api";
import type { LoanProduct } from "./types";

/** Server-side loaders used by the pages to prefetch (ADR-002 R1). */
export async function getProducts(): Promise<LoanProduct[]> {
  return (await apiFetch<ProductDto[]>("/products")).map(toLoanProduct);
}

export async function getProduct(code: string): Promise<LoanProduct> {
  return toLoanProduct(await apiFetch<ProductDto>(`/products/${encodeURIComponent(code)}`));
}

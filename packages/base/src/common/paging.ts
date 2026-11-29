import type { ProblemFieldError } from "@whitebank/core";

export const PAGE_SIZES = [10, 20, 30, 50];

export type Paging = { page: number; pageSize: number };
export type PageOf<T> = { items: T[]; total: number; page: number; pageSize: number };

/** Whether the caller asked for a page (`page` or `pageSize` sent). */
export const wantsPage = (query: Record<string, unknown>) =>
  query.page !== undefined || query.pageSize !== undefined;

/**
 * `page` (from 1, default 1) and `pageSize` (10, 20, 30 or 50) from the query; problems go into
 * `errors` as `page_invalid` / `page_size_invalid`.
 */
export function readPaging(
  query: Record<string, unknown>,
  defaultSize: number,
  errors: ProblemFieldError[],
): Paging {
  const text = (key: string) => {
    const v = query[key];
    return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  };
  const pageText = text("page");
  const page = pageText === null ? 1 : Number(pageText);
  if (!Number.isInteger(page) || page < 1 || page > 1_000_000)
    errors.push({ field: "page", code: "page_invalid" });
  const sizeText = text("pageSize");
  const pageSize = sizeText === null ? defaultSize : Number(sizeText);
  if (!PAGE_SIZES.includes(pageSize)) errors.push({ field: "pageSize", code: "page_size_invalid" });
  return { page, pageSize };
}

/** A LIKE pattern for a search text, with %, _ and \\ escaped. */
export const likePattern = (search: string) => `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

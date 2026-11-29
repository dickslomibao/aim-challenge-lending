/**
 * A list's view in the URL, as plain functions (no React): used by the pages' server prefetch and
 * by the client hook (`use-list-params.ts`) alike, so both build the same query key.
 */
import { PAGE_SIZES } from "./use-paged";

export const ALL = "all";
export const DEFAULT_PAGE_SIZE = 10;

/** A list's view as it sits in the URL: filters (empty = not set), page and page size. */
export type ListView<K extends string> = Record<K, string> & {
  q: string;
  page: number;
  pageSize: number;
};

/**
 * Reads a list's view from URL search params (spec "View in the URL"). Shared by the page's
 * server prefetch and the client hook, so both build the same query key. `prefix` namespaces the
 * keys when two lists share a page.
 */
export function readListView<K extends string>(
  params: { get(key: string): string | null },
  keys: readonly K[],
  { prefix = "", pageSize = DEFAULT_PAGE_SIZE } = {},
): ListView<K> {
  const get = (key: string) => params.get(prefix + key) ?? "";
  const page = Number(get("page"));
  const size = Number(get("pageSize"));
  const view = { q: get("q").trim() } as ListView<K>;
  for (const key of keys) (view as Record<string, string>)[key] = get(key);
  view.page = Number.isInteger(page) && page >= 1 ? page : 1;
  view.pageSize = (PAGE_SIZES as readonly number[]).includes(size) ? size : pageSize;
  return view;
}

/** A page's `searchParams` (Next.js) as `URLSearchParams`, for `readListView` on the server. */
export function paramsOf(record: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record))
    if (typeof value === "string") params.set(key, value);
    else if (Array.isArray(value) && value[0] !== undefined) params.set(key, value[0]);
  return params;
}

/** `URLSearchParams` from a record, leaving out empty values and `ALL`. */
export function toSearchParams(values: Record<string, string | number>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== "" && value !== ALL) params.set(key, String(value));
  return params;
}

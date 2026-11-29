export const PAGE_SIZES = [10, 20, 30, 50] as const;

/** Case-insensitive: does any of the fields contain the search text? An empty search matches all. */
export function matchesSearch(search: string, ...fields: (string | null | undefined)[]): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => f?.toLowerCase().includes(q));
}

/**
 * One page of rows already in the browser, for a page and page size read from the URL (lists too
 * small to page on the server: Products, a funnel step's stalled cases).
 */
export function pageOf<T>(rows: readonly T[], page: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  return {
    page: current,
    total: rows.length,
    rows: rows.slice((current - 1) * pageSize, current * pageSize),
  };
}

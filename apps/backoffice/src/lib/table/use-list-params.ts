"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { ALL, readListView } from "./list-view";

export { ALL, DEFAULT_PAGE_SIZE, paramsOf, readListView, toSearchParams } from "./list-view";
export type { ListView } from "./list-view";

/**
 * A list's view kept in the URL: the current values, setters that write the address with
 * `router.replace` (a filter or page size change goes back to page 1), and a search box value
 * written 300 ms after typing stops.
 */
export function useListParams<K extends string>(
  keys: readonly K[],
  options: { prefix?: string; pageSize?: number } = {},
) {
  const { prefix = "" } = options;
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const view = readListView(params, keys, options);
  // The latest params, so a delayed write (the search) never undoes a filter set meanwhile.
  const latest = useRef(params);
  useLayoutEffect(() => {
    latest.current = params;
  });

  const write = (changes: Record<string, string | number | null>) => {
    const next = new URLSearchParams(latest.current.toString());
    for (const [key, value] of Object.entries(changes)) {
      const name = prefix + key;
      if (value === null || value === "" || value === ALL) next.delete(name);
      else next.set(name, String(value));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // The search box: typed locally, written to the URL once typing stops.
  const [search, setSearch] = useState(view.q);
  const written = useRef(view.q);
  useEffect(() => {
    if (search.trim() === written.current) return;
    const timer = setTimeout(() => {
      written.current = search.trim();
      write({ q: search.trim(), page: null });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- writes the latest params on fire
  }, [search]);

  const active = view.q !== "" || keys.some((k) => view[k] !== "") || search.trim() !== "";
  return {
    view,
    search,
    setSearch,
    active,
    setFilter: (key: K, value: string) => write({ [key]: value, page: null }),
    setFilters: (values: Partial<Record<K, string>>) => write({ ...values, page: null }),
    setPage: (page: number) => write({ page: page === 1 ? null : page }),
    setPageSize: (size: number) => write({ pageSize: size, page: null }),
    clear: () => {
      setSearch("");
      written.current = "";
      write(Object.fromEntries([...keys, "q", "page"].map((k) => [k, null])));
    },
  };
}

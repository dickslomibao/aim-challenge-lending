import { useSyncExternalStore } from "react";
import { vi } from "vitest";

/**
 * A fake `next/navigation` for component tests: search params live in a small store, so
 * `router.replace` re-renders the list like a real navigation. Use with
 * `vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule))`.
 */
let params = new URLSearchParams();
let pathname = "/";
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const navigation = {
  /** Sets the address before rendering, e.g. reset("/applications", "q=joel&page=2"). */
  reset(path = "/", query = "") {
    pathname = path;
    params = new URLSearchParams(query);
    navigation.replace.mockClear();
    navigation.push.mockClear();
    notify();
  },
  /** The current query string. */
  query: () => params.toString(),
  replace: vi.fn((url: string) => {
    params = new URLSearchParams(url.split("?")[1] ?? "");
    notify();
  }),
  push: vi.fn(),
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// One router object, stable across renders like Next's.
const router = { replace: navigation.replace, push: navigation.push, refresh: vi.fn() };

export const navigationModule = {
  useSearchParams: () => useSyncExternalStore(subscribe, () => params),
  usePathname: () => pathname,
  useRouter: () => router,
};

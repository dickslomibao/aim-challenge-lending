// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { navigation } from "@/test/navigation";
import { readListView, toSearchParams, useListParams } from "./use-list-params";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

beforeEach(() => navigation.reset("/applications"));
afterEach(() => vi.useRealTimers());

describe("readListView", () => {
  it("reads filters, page and page size with defaults and a prefix", () => {
    const view = readListView(new URLSearchParams("q=joel&status=declined&page=2&pageSize=20"), [
      "status",
    ] as const);
    expect(view).toEqual({ q: "joel", status: "declined", page: 2, pageSize: 20 });
    expect(readListView(new URLSearchParams("page=0&pageSize=7"), [] as const)).toMatchObject({
      page: 1,
      pageSize: 10,
    });
    expect(
      readListView(new URLSearchParams("cases_q=x"), [] as const, { prefix: "cases_" }).q,
    ).toBe("x");
  });

  it("toSearchParams leaves out empty values and all", () => {
    expect(toSearchParams({ q: "", status: "all", page: 2 }).toString()).toBe("page=2");
  });
});

describe("useListParams", () => {
  it("writes a filter to the URL and goes back to page 1", () => {
    navigation.reset("/applications", "page=3");
    const { result } = renderHook(() => useListParams(["status"] as const));
    act(() => result.current.setFilter("status", "declined"));
    expect(navigation.replace).toHaveBeenLastCalledWith("/applications?status=declined", {
      scroll: false,
    });
    expect(result.current.view).toMatchObject({ status: "declined", page: 1 });
  });

  it("writes the page and the page size", () => {
    const { result } = renderHook(() => useListParams([] as const));
    act(() => result.current.setPage(2));
    expect(navigation.query()).toBe("page=2");
    act(() => result.current.setPageSize(50));
    expect(navigation.query()).toBe("pageSize=50");
  });

  it("writes the search 300 ms after typing stops, back on page 1", () => {
    vi.useFakeTimers();
    navigation.reset("/applications", "page=4");
    const { result } = renderHook(() => useListParams([] as const));
    act(() => result.current.setSearch("jo"));
    act(() => result.current.setSearch("joel"));
    expect(navigation.replace).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(300));
    expect(navigation.query()).toBe("q=joel");
  });

  it("clears the search and filters", () => {
    navigation.reset("/applications", "q=joel&status=declined&page=2&pageSize=20");
    const { result } = renderHook(() => useListParams(["status"] as const));
    expect(result.current.active).toBe(true);
    act(() => result.current.clear());
    expect(navigation.query()).toBe("pageSize=20");
  });

  it("keeps a filter set while the search is still waiting to be written", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useListParams(["status"] as const));
    act(() => result.current.setSearch("ben"));
    act(() => result.current.setFilter("status", "declined"));
    act(() => vi.advanceTimersByTime(300));
    expect(navigation.query()).toBe("status=declined&q=ben");
  });
});

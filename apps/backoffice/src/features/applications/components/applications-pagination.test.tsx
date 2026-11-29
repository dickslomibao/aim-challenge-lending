// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { navigation } from "@/test/navigation";
import { renderWithProviders, sessions } from "../../../test/render";
import { mockSummaries } from "../mock-data";
import { pagedApplications } from "../test-paging";
import type { ApplicationStatus, ApplicationSummary } from "../types";
import { ApplicationsView } from "./applications-view";
import { NewApplicationProvider } from "./new-application-provider";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const m = messages.applications;
const t = messages.table;
const names = ["Maria Santos", "Joel Reyes", "Rosa Villanueva"];
const statuses: ApplicationStatus[] = ["booked", "referred", "declined"];
/** 68 applications, newest first: APP-2068 … APP-2001, cycling Maria / Joel / Rosa. */
const many: ApplicationSummary[] = Array.from({ length: 68 }, (_, i) => {
  const n = 68 - i;
  return {
    ...mockSummaries[0]!,
    id: `app-${n}`,
    reference: `APP-${2000 + n}`,
    applicant: { id: `a-${n % 3}`, name: names[n % 3]! },
    status: statuses[n % 3]!,
  };
});

/** The paged API over these rows (it filters and pages like the server). */
function install(rows: ApplicationSummary[] = many) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://test");
    const body = url.pathname === "/api/applications" ? pagedApplications(rows, url) : [];
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}
const render = () =>
  renderWithProviders(
    <NewApplicationProvider>
      <ApplicationsView />
    </NewApplicationProvider>,
    { session: sessions.paolo },
  );
const open = async (query = "") => {
  navigation.reset("/applications", query);
  const api = install();
  render();
  await screen.findAllByTestId(/^application-row-/);
  return { user: userEvent.setup(), ...api };
};
const rows = () => screen.getAllByTestId(/^application-row-/);
const urls = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.map(([u]) => String(u));

beforeEach(() => navigation.reset("/applications"));
afterEach(() => vi.unstubAllGlobals());

describe("Applications: server paging, search, filters and the URL", () => {
  it("Paging Applications: the next page shows rows 11–20 of 68 on page 2 of 7", async () => {
    const { user } = await open();
    expect(rows()).toHaveLength(10);
    await user.click(screen.getByRole("button", { name: t.next }));
    await waitFor(() =>
      expect(rows()[0]).toHaveAttribute("data-testid", "application-row-APP-2058"),
    );
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("11–20 of 68");
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 2 of 7");
    expect(screen.getByRole("button", { name: t.previous })).toBeEnabled();
  });

  it("Next page from the server: page 2 of 10 rows is requested, and the URL says page=2", async () => {
    const { user, fetchMock } = await open();
    expect(urls(fetchMock)).toContain("/api/applications?page=1&pageSize=10");
    await user.click(screen.getByRole("button", { name: t.next }));
    await waitFor(() => expect(urls(fetchMock)).toContain("/api/applications?page=2&pageSize=10"));
    expect(navigation.query()).toBe("page=2");
  });

  it("Rows per page: 50 from page 3 shows rows 1–50 on page 1 of 2", async () => {
    const { user } = await open("page=3");
    await user.click(screen.getByRole("combobox", { name: t.rowsPerPage }));
    await user.click(await screen.findByRole("option", { name: "50" }));
    await waitFor(() => expect(rows()).toHaveLength(50));
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 2");
    expect(navigation.query()).toBe("pageSize=50");
  });

  it("Search narrows the list: “joel” shows only Joel's applications", async () => {
    const { user } = await open();
    await user.type(screen.getByRole("searchbox", { name: t.search }), "joel");
    await waitFor(() =>
      expect(screen.getByTestId("pagination-range")).toHaveTextContent("1–10 of 23"),
    );
    for (const row of rows()) expect(row).toHaveTextContent("Joel Reyes");
    expect(navigation.query()).toBe("q=joel");
  });

  it("Filter by status: Declined shows only declined applications", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("combobox", { name: m.columns.status }));
    await user.click(await screen.findByRole("option", { name: m.status.declined }));
    await waitFor(() => expect(screen.getByTestId("pagination-range")).toHaveTextContent("of 23"));
    for (const row of rows()) expect(within(row).getByText(m.status.declined)).toBeInTheDocument();
  });

  it("Search from a later page: typing goes back to page 1 of the matches", async () => {
    const { user } = await open("page=7");
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 7 of 7");
    await user.type(screen.getByRole("searchbox", { name: t.search }), "rosa");
    await waitFor(() =>
      expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 3"),
    );
    expect(navigation.query()).toBe("q=rosa");
  });

  it("Reload keeps the view: the URL's search, status and page open the same rows", async () => {
    const { fetchMock } = await open("q=joel&status=referred&page=2");
    expect(urls(fetchMock)).toContain(
      "/api/applications?q=joel&status=referred&page=2&pageSize=10",
    );
    expect(screen.getByRole("searchbox", { name: t.search })).toHaveValue("joel");
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("11–20 of 23");
  });

  it("Nothing matches: the list says so and Clear filters shows every application again", async () => {
    const { user } = await open();
    await user.type(screen.getByRole("searchbox", { name: t.search }), "nobody");
    const empty = await screen.findByTestId("no-matches");
    expect(empty).toHaveTextContent(t.noMatches);
    await user.click(within(empty).getByRole("button", { name: t.clear }));
    await waitFor(() =>
      expect(screen.getByTestId("pagination-range")).toHaveTextContent("1–10 of 68"),
    );
    expect(navigation.query()).toBe("");
  });

  it("Submitted between two dates: From and To 29 November show only that day's applications", async () => {
    const days = ["2026-11-28T02:00:00Z", "2026-11-29T02:00:00Z", "2026-11-30T02:00:00Z"];
    const dated = days.map((createdAt, i) => ({
      ...many[i]!,
      reference: `APP-${2100 + i}`,
      createdAt,
    }));
    navigation.reset("/applications");
    install(dated);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T04:00:00Z"));
    try {
      render();
      await screen.findByTestId("application-row-APP-2100");
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: t.from }));
      await user.click(
        within(await screen.findByRole("grid")).getByRole("button", { name: /29th/ }),
      );
      await user.click(screen.getByRole("button", { name: t.to }));
      await user.click(
        within(await screen.findByRole("grid")).getByRole("button", { name: /29th/ }),
      );
      await waitFor(() =>
        expect(rows().map((r) => r.dataset.testid)).toEqual(["application-row-APP-2101"]),
      );
      expect(navigation.query()).toBe("from=2026-11-29&to=2026-11-29");
    } finally {
      vi.useRealTimers();
    }
  });
});

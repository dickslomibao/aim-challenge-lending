// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import type { Session } from "@/lib/session/types";
import type { AuditPageDto } from "../api";
import { AuditLogView } from "./audit-log-view";
import { navigation } from "@/test/navigation";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const m = messages.audit;

const limitChange = {
  seq: 7,
  at: "2026-11-29T10:00:00.000Z",
  actor: { id: "u-leo", name: "Leo Santiago" },
  category: "user",
  action: "user.limit_changed",
  entity: { type: "user", id: "u-ben", label: "Ben Ocampo" },
  detail: { before: { limit: "100000.00" }, after: { limit: "150000.00" } },
};
const submitted = {
  seq: 6,
  at: "2026-11-29T09:00:00.000Z",
  actor: { id: "u-paolo", name: "Paolo Tan" },
  category: "application",
  action: "submitted",
  entity: { type: "application", id: "a-1005", label: "APP-1005" },
  detail: {},
};
const decided = {
  seq: 5,
  at: "2026-11-29T09:00:00.000Z",
  actor: null,
  category: "application",
  action: "decided",
  entity: { type: "application", id: "a-1005", label: "APP-1005" },
  detail: { outcome: "referred", reasonCodes: ["REF_GREY_ZONE", "REF_THIN_FILE"] },
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

type Page = Pick<AuditPageDto, "events"> & { total?: number };

/** The audit API behind the proxy; pages by `page` (default 1), chain status as given. */
function installAudit(
  pages: Record<string, Page>,
  chain = { intact: true, count: 7, brokenAt: null as number | null },
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://app.test");
    if (url.pathname === "/api/audit-events/verify") return json(chain);
    if (url.pathname === "/api/audit-events") {
      const page = url.searchParams.get("page") ?? "1";
      const found = pages[page] ?? { events: [] };
      return json({
        events: found.events,
        page: Number(page),
        pageSize: Number(url.searchParams.get("pageSize") ?? 50),
        total: found.total ?? found.events.length,
      });
    }
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

const open = (session: Session = sessions.diane) =>
  renderWithProviders(<AuditLogView />, { session });

beforeEach(() => navigation.reset("/compliance/audit-log"));
afterEach(() => vi.unstubAllGlobals());

describe("Compliance › Audit log", () => {
  it("Compliance reads the log: Leo's limit change on top, before → after, and the chain verified", async () => {
    installAudit({ "1": { events: [limitChange, submitted, decided] } });
    open();
    const top = await screen.findByTestId("audit-row-7");
    expect(top).toHaveTextContent("Leo Santiago");
    // 10:00 UTC shown in Manila time, like the rest of the app and the date filters.
    expect(top).toHaveTextContent("Nov 29, 2026, 6:00 PM");
    expect(top).toHaveTextContent(m.actions.user_limit_changed);
    expect(top).toHaveTextContent("Ben Ocampo");
    expect(within(top).getByTestId("audit-change")).toHaveTextContent("Limit: ₱100,000 → ₱150,000");
    expect(await screen.findByTestId("audit-chain")).toHaveTextContent("Chain verified · 7 events");
    // The system's steps say so; the decision's reason codes are listed.
    const system = screen.getByTestId("audit-row-5");
    expect(system).toHaveTextContent(m.system);
    expect(system).toHaveTextContent("REF_GREY_ZONE, REF_THIN_FILE");
  });

  it("No access: Paolo sees the message and nothing is requested", () => {
    const { fetchMock } = installAudit({});
    open(sessions.paolo);
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("links application references for Diane (application.view), plain text for Leo", async () => {
    installAudit({ "1": { events: [submitted] } });
    const view = open(sessions.diane);
    expect(await screen.findByRole("link", { name: "APP-1005" })).toHaveAttribute(
      "href",
      "/applications/a-1005",
    );
    view.unmount();
    installAudit({ "1": { events: [submitted] } });
    open(sessions.leo);
    expect(await screen.findByTestId("audit-row-6")).toHaveTextContent("APP-1005");
    expect(screen.queryByRole("link", { name: "APP-1005" })).not.toBeInTheDocument();
  });

  it("sends the search, category and dates as filters", async () => {
    const { fetchMock } = installAudit({ "1": { events: [limitChange] } });
    open();
    await screen.findByTestId("audit-row-7");
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: messages.table.search }), "Ben{Enter}");
    await user.click(screen.getByRole("combobox", { name: m.filters.category }));
    await user.click(await screen.findByRole("option", { name: m.categories.user }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([u]) => String(u));
      expect(urls).toContain("/api/audit-events?q=Ben&category=user");
    });
    // The view is kept in the URL (reload, back / forward, shared links).
    expect(navigation.query()).toBe("category=user&q=Ben");
  });

  it("sends the dates picked in the From and To calendars", async () => {
    const { fetchMock } = installAudit({ "1": { events: [limitChange] } });
    open();
    await screen.findByTestId("audit-row-7");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.filters.from }));
    await user.click(within(await screen.findByRole("grid")).getByRole("button", { name: /10th/ }));
    await user.click(screen.getByRole("button", { name: m.filters.to }));
    await user.click(within(await screen.findByRole("grid")).getByRole("button", { name: /20th/ }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([u]) => String(u))).toContainEqual(
        expect.stringMatching(/^\/api\/audit-events\?from=\d{4}-\d{2}-10&to=\d{4}-\d{2}-20$/),
      ),
    );
  });

  it("Paging the log: the next page is read from the server, 51–60 of 60 on page 2 of 2", async () => {
    const { fetchMock } = installAudit({
      "1": { events: [limitChange], total: 60 },
      "2": { events: [submitted], total: 60 },
    });
    open();
    await screen.findByTestId("audit-row-7");
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 2");
    await userEvent.setup().click(screen.getByRole("button", { name: messages.table.next }));
    expect(await screen.findByTestId("audit-row-6")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([u]) => String(u))).toContain("/api/audit-events?page=2");
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("51–60 of 60");
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 2 of 2");
  });

  it("shows where the chain breaks", async () => {
    installAudit({ "1": { events: [limitChange] } }, { intact: false, count: 7, brokenAt: 4 });
    open();
    expect(await screen.findByTestId("audit-chain")).toHaveTextContent("Chain broken at #4");
  });
});

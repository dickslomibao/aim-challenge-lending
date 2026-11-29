// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import type { Session } from "@/lib/session/types";
import type { AuditPageDto } from "../api";
import { AuditLogView } from "./audit-log-view";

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

/** The audit API behind the proxy; pages by `before`, chain status as given. */
function installAudit(
  pages: Record<string, AuditPageDto>,
  chain = { intact: true, count: 7, brokenAt: null as number | null },
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://app.test");
    if (url.pathname === "/api/audit-events/verify") return json(chain);
    if (url.pathname === "/api/audit-events")
      return json(
        pages[url.searchParams.get("before") ?? "first"] ?? { events: [], nextBefore: null },
      );
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

const open = (session: Session = sessions.diane) =>
  renderWithProviders(<AuditLogView />, { session });

afterEach(() => vi.unstubAllGlobals());

describe("Compliance › Audit log", () => {
  it("Compliance reads the log: Leo's limit change on top, before → after, and the chain verified", async () => {
    installAudit({ first: { events: [limitChange, submitted, decided], nextBefore: null } });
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
    installAudit({ first: { events: [submitted], nextBefore: null } });
    const view = open(sessions.diane);
    expect(await screen.findByRole("link", { name: "APP-1005" })).toHaveAttribute(
      "href",
      "/applications/a-1005",
    );
    view.unmount();
    installAudit({ first: { events: [submitted], nextBefore: null } });
    open(sessions.leo);
    expect(await screen.findByTestId("audit-row-6")).toHaveTextContent("APP-1005");
    expect(screen.queryByRole("link", { name: "APP-1005" })).not.toBeInTheDocument();
  });

  it("sends the search, category and dates as filters", async () => {
    const { fetchMock } = installAudit({ first: { events: [limitChange], nextBefore: null } });
    open();
    await screen.findByTestId("audit-row-7");
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: m.filters.search }), "Ben{Enter}");
    await user.click(screen.getByRole("combobox", { name: m.filters.category }));
    await user.click(await screen.findByRole("option", { name: m.categories.user }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([u]) => String(u));
      expect(urls).toContain("/api/audit-events?q=Ben&category=user");
    });
  });

  it("sends the dates picked in the From and To calendars", async () => {
    const { fetchMock } = installAudit({ first: { events: [limitChange], nextBefore: null } });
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

  it("Load more asks for the page after the cursor", async () => {
    const { fetchMock } = installAudit({
      first: { events: [limitChange], nextBefore: 7 },
      "7": { events: [submitted], nextBefore: null },
    });
    open();
    await screen.findByTestId("audit-row-7");
    await userEvent.setup().click(screen.getByRole("button", { name: m.loadMore }));
    expect(await screen.findByTestId("audit-row-6")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([u]) => String(u))).toContain("/api/audit-events?before=7");
    expect(screen.queryByRole("button", { name: m.loadMore })).not.toBeInTheDocument();
  });

  it("shows where the chain breaks", async () => {
    installAudit(
      { first: { events: [limitChange], nextBefore: null } },
      { intact: false, count: 7, brokenAt: 4 },
    );
    open();
    expect(await screen.findByTestId("audit-chain")).toHaveTextContent("Chain broken at #4");
  });
});

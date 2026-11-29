// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import type { Session } from "@/lib/session/types";
import { mockSummaries } from "../mock-data";
import type { ApplicationStatus, ApplicationSummary, ClosingList } from "../types";
import { navigation } from "@/test/navigation";
import { pagedApplications } from "../test-paging";
import { ClosingView } from "./closing-view";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const ta = messages.applications;
const tc = messages.closing;
const t = messages.table;

const row = (n: number, status: ApplicationStatus, extra: Partial<ApplicationSummary> = {}) => ({
  ...mockSummaries[0]!,
  id: `app-${n}`,
  reference: `APP-${3000 + n}`,
  status,
  ...extra,
});

/** The paged API over these rows, filtering like the server (limit against the session's). */
function install(rows: ApplicationSummary[], authorityLimit: string | null = null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(
          JSON.stringify(
            pagedApplications(rows, new URL(String(input), "http://test"), authorityLimit),
          ),
          { headers: { "content-type": "application/json" } },
        ),
    ),
  );
}
const open = async (list: ClosingList, rows: ApplicationSummary[], session: Session) => {
  install(rows, session.authorityLimit);
  renderWithProviders(<ClosingView list={list} />, { session });
  await screen.findByTestId(`closing-row-${rows[0]!.reference}`);
  return userEvent.setup();
};
const shown = () => screen.getAllByTestId(/^closing-row-/);

beforeEach(() => navigation.reset("/closing"));
afterEach(() => vi.unstubAllGlobals());

describe("Closing lists: pagination, search and filters", () => {
  it("Booking filters by status (signed or booking requested) and searches", async () => {
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => row(i + 1, "signed")),
      ...Array.from({ length: 3 }, (_, i) => row(i + 10, "booking_requested")),
    ];
    const user = await open("booking", rows, sessions.marco);
    await user.click(screen.getByRole("combobox", { name: ta.columns.status }));
    await user.click(await screen.findByRole("option", { name: ta.status.booking_requested }));
    await waitFor(() => expect(shown()).toHaveLength(3));
    await user.type(screen.getByRole("searchbox", { name: t.search }), "3011");
    await waitFor(() => expect(shown()).toHaveLength(1));
    expect(navigation.query()).toContain("q=3011");
  });

  it("Approvals filters within or above the approver's limit", async () => {
    const rec = (amount: string) => ({
      recommendation: { outcome: "counter_offer" as const, amount, by: "Paolo Tan" },
    });
    const rows = [
      row(1, "recommended", rec("80000.00")),
      row(2, "recommended", rec("120000.00")),
      row(3, "recommended", rec("150000.00")),
    ];
    const user = await open("approvals", rows, sessions.ben); // ₱100,000 limit
    await user.click(screen.getByRole("combobox", { name: tc.columns.withinLimit }));
    await user.click(await screen.findByRole("option", { name: tc.limit.above }));
    expect(shown().map((r) => r.dataset.testid)).toEqual([
      "closing-row-APP-3002",
      "closing-row-APP-3003",
    ]);
    // No status filter on a list with a single status.
    expect(screen.queryByRole("combobox", { name: ta.columns.status })).not.toBeInTheDocument();
  });

  it("Disbursements page 10 at a time with the pagination bar", async () => {
    const rows = Array.from({ length: 23 }, (_, i) => row(i + 1, "booked"));
    const user = await open("disbursements", rows, sessions.lara);
    expect(shown()).toHaveLength(10);
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 3");
    await user.click(screen.getByRole("button", { name: t.last }));
    await waitFor(() => expect(shown()).toHaveLength(3));
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("21–23 of 23");
  });

  it("says nothing matches and clears", async () => {
    const user = await open("exceptions", [row(1, "booking_failed")], sessions.lara);
    await user.type(screen.getByRole("searchbox", { name: t.search }), "zzz");
    const empty = await screen.findByTestId("no-matches");
    await user.click(within(empty).getByRole("button", { name: t.clear }));
    await waitFor(() => expect(shown()).toHaveLength(1));
  });

  it("Empty list: Work queues with no referred cases still shows its search, filters and pagination bar, with its message", async () => {
    install([]);
    renderWithProviders(<ClosingView list="queues" />, { session: sessions.paolo });
    expect(await screen.findByTestId("empty-list")).toHaveTextContent(tc.queues.empty);
    expect(screen.getByRole("searchbox", { name: t.search })).toBeInTheDocument();
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("0–0 of 0");
  });
});

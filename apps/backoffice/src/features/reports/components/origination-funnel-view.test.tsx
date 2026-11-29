// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import type { Session } from "@/lib/session/types";
import { renderWithProviders, sessions } from "../../../test/render";
import type { OriginationFunnel, StalledCase } from "../types";
import { OriginationFunnelView } from "./origination-funnel-view";
import { navigation } from "@/test/navigation";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const m = messages.reports.funnel;
const period = { from: "2026-10-31", to: "2026-11-29" };
const f1f2: OriginationFunnel = {
  ...period,
  submitted: 3,
  approved: 2,
  booked: 1,
  declined: 1,
  inReview: 0,
  approvalRate: 66.7,
  bookingRate: 50,
  bookedValue: "150000.00",
  paths: { auto: 1, afterReview: 1, straightThroughRate: 50 },
  value: {
    requested: "400000.00",
    approved: "270000.00",
    booked: "150000.00",
    counterOfferReduction: "80000.00",
  },
  daily: [],
  outages: {
    decided: 0,
    referred: 0,
    declined: 0,
    bySource: [],
    booking: { failures: 0, cases: 0, recovered: 0 },
    signature: { failures: 0, cases: 0, recovered: 0 },
  },
  stalls: [
    { stage: "awaiting_review", count: 0 },
    { stage: "awaiting_approval", count: 0 },
    { stage: "not_signed", count: 0 },
    { stage: "not_booked", count: 1 },
    { stage: "booking_requested", count: 0 },
    { stage: "booking_failed", count: 0 },
  ],
  products: [
    {
      code: "PL",
      name: "Personal loan",
      submitted: 3,
      approved: 2,
      approvalRate: 66.7,
      booked: 1,
      bookedValue: "150000.00",
    },
  ],
};
const empty: OriginationFunnel = {
  ...period,
  submitted: 0,
  approved: 0,
  booked: 0,
  declined: 0,
  inReview: 0,
  approvalRate: null,
  bookingRate: null,
  bookedValue: "0.00",
  paths: { auto: 0, afterReview: 0, straightThroughRate: null },
  value: { requested: "0.00", approved: "0.00", booked: "0.00", counterOfferReduction: "0.00" },
  daily: [],
  outages: {
    decided: 0,
    referred: 0,
    declined: 0,
    bySource: [],
    booking: { failures: 0, cases: 0, recovered: 0 },
    signature: { failures: 0, cases: 0, recovered: 0 },
  },
  stalls: [],
  products: [],
};

const mariaWaiting: StalledCase[] = [
  {
    id: "app-maria",
    reference: "APP-000101",
    applicant: "Maria Santos",
    amount: "150000.00",
    since: "2026-11-29T01:00:00.000Z",
    daysWaiting: 0,
  },
];

function install(body: OriginationFunnel, cases: StalledCase[] = mariaWaiting) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL) =>
      new Response(JSON.stringify(String(input).includes("/cases?") ? cases : body), {
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}
const open = (session: Session = sessions.rina) =>
  renderWithProviders(<OriginationFunnelView initialPeriod={period} />, { session });

beforeEach(() => navigation.reset("/reports/origination-funnel"));
afterEach(() => vi.unstubAllGlobals());

describe("Reports › Origination funnel", () => {
  it("Rina reads the funnel: counters, bars, outcomes and the Personal loan row", async () => {
    const { fetchMock } = install(f1f2);
    open();
    const submitted = await screen.findByTestId("count-submitted");
    expect(submitted).toHaveTextContent("3");
    expect(screen.getByTestId("count-approved")).toHaveTextContent("267% of submitted");
    expect(screen.getByTestId("count-booked")).toHaveTextContent(
      "150% of approved · ₱150,000 lent",
    );
    expect(within(screen.getByTestId("funnel-bars")).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByTestId("outcome-declined")).toHaveTextContent("1");
    expect(screen.getByTestId("outcome-inReview")).toHaveTextContent("0");
    expect(screen.getByTestId("product-PL")).toHaveTextContent("Personal loan32" + "67%1₱150,000");
    expect(screen.getByRole("note")).toHaveTextContent(m.note);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/reports/origination-funnel?from=2026-10-31&to=2026-11-29",
    );
  });

  it("Changing the period: From 20 October and To 15 November request the funnel again", async () => {
    const { fetchMock } = install(f1f2);
    open();
    await screen.findByTestId("count-submitted");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.from }));
    await user.click(
      within(await screen.findByRole("grid")).getByRole("button", { name: /October 20th/ }),
    );
    await user.click(screen.getByRole("button", { name: m.to }));
    await user.click(
      within(await screen.findByRole("grid")).getByRole("button", { name: /November 15th/ }),
    );
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([u]) => String(u))).toContain(
        "/api/reports/origination-funnel?from=2026-10-20&to=2026-11-15",
      ),
    );
  });

  it("No access: Paolo sees the message and nothing is requested", () => {
    const { fetchMock } = install(f1f2);
    open(sessions.paolo);
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says so when nothing was submitted in the period", async () => {
    install(empty);
    open();
    expect(await screen.findByTestId("funnel-empty")).toHaveTextContent(m.empty);
  });

  it("shows the approval paths and the value funnel with the counter-offer reduction", async () => {
    install(f1f2);
    open();
    expect(await screen.findByTestId("straight-through")).toHaveTextContent("50% straight through");
    expect(screen.getByTestId("path-auto")).toHaveTextContent("1");
    expect(screen.getByTestId("path-afterReview")).toHaveTextContent("1");
    expect(screen.getByTestId("value-requested")).toHaveTextContent("₱400,000");
    expect(screen.getByTestId("value-approved")).toHaveTextContent("₱270,000");
    expect(screen.getByTestId("value-booked")).toHaveTextContent("₱150,000");
    expect(screen.getByTestId("value-reduction")).toHaveTextContent(
      "₱80,000 reduced by counter-offers",
    );
  });

  it("Opening a stalled step: Rina clicks Signed, not booked and sees Maria linked to the case", async () => {
    const { fetchMock } = install(f1f2);
    open();
    const user = userEvent.setup();
    await user.click(
      within(await screen.findByTestId("stall-not_booked")).getByRole("button", {
        name: new RegExp(m.stages.not_booked),
      }),
    );
    const table = await screen.findByTestId("stalled-cases");
    const link = within(table).getByRole("link", { name: "APP-000101" });
    expect(link).toHaveAttribute("href", "/applications/app-maria");
    expect(within(table).getByText("Maria Santos")).toBeInTheDocument();
    expect(within(table).getByText("₱150,000")).toBeInTheDocument();
    expect(within(table).getByText("0 days")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([u]) => String(u))).toContain(
      "/api/reports/origination-funnel/cases?stage=not_booked&from=2026-10-31&to=2026-11-29",
    );
    // The list has search and the pagination bar.
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("1–1 of 1");
    await user.type(screen.getByRole("searchbox", { name: messages.table.search }), "nobody");
    expect(await screen.findByTestId("no-matches")).toBeInTheDocument();
    expect(navigation.query()).toBe("cases_q=nobody");
    // Steps with no cases are not clickable.
    expect(
      within(screen.getByTestId("stall-awaiting_review")).queryByRole("button"),
    ).not.toBeInTheDocument();
  });

  it("Counts without names: Leo sees the stalled counts but cannot open a list", async () => {
    const { fetchMock } = install(f1f2);
    open(sessions.leo);
    const step = await screen.findByTestId("stall-not_booked");
    expect(step).toHaveTextContent("1");
    expect(within(step).queryByRole("button")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([u]) => String(u)).some((u) => u.includes("/cases"))).toBe(
      false,
    );
  });
});

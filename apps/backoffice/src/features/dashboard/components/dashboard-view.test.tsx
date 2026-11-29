// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import type { ApplicationSummary, NextStepCounts } from "@/features/applications/types";
import { defaultPeriod, previousPeriod } from "@/features/reports/api";
import type { OriginationFunnel } from "@/features/reports/types";
import type { Session } from "@/lib/session/types";
import { renderWithProviders, sessions } from "../../../test/render";
import { manilaToday, monthPeriod, recentMonths } from "../months";
import { DashboardView } from "./dashboard-view";

const m = messages.dashboard;
const counts = (c: Partial<NextStepCounts>): NextStepCounts => ({
  applications: 0,
  booking: 0,
  bookingExceptions: 0,
  workQueues: 0,
  approvals: 0,
  ...c,
});
const funnel: OriginationFunnel = {
  from: "2026-11-01",
  to: "2026-11-30",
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
  daily: [
    { day: "2026-11-29", submitted: 0, booked: 0 },
    { day: "2026-11-30", submitted: 3, booked: 1 },
  ],
  outages: {
    decided: 4,
    referred: 4,
    declined: 0,
    bySource: [
      { source: "bureau", cases: 3 },
      { source: "kycAml", cases: 0 },
      { source: "coreCustomer", cases: 1 },
    ],
    booking: { failures: 4, cases: 3, recovered: 3 },
    signature: { failures: 0, cases: 0, recovered: 0 },
  },
  stalls: [],
  products: [],
};
const joel: ApplicationSummary = {
  id: "app-joel",
  reference: "APP-1035",
  status: "signed",
  applicant: { id: "joel", name: "Joel Reyes" },
  product: { code: "PL", name: "Personal loan" },
  amount: "200000.00",
  tenorMonths: 36,
  createdAt: "2026-11-30T01:00:00.000Z",
  booking: null,
  recommendation: null,
  approvedTerms: { amount: "120000.00", tenorMonths: 36 },
};

const before = previousPeriod(defaultPeriod());
const monthName = (month: string) =>
  new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const auditPage = {
  events: [5, 4, 3, 2, 1].map((seq) => ({
    seq,
    at: minutesAgo(2 + (5 - seq) * 3),
    actor: { id: "u-lara", name: seq === 5 ? "Lara Gomez" : "Paolo Tan" },
    category: "application",
    action: "submitted",
    entity: { type: "application", id: "app-joel", label: "APP-1035" },
    detail: {},
  })),
  page: 1,
  pageSize: 50,
  total: 5,
};

const user = (name: string, roleKey: string, status = "active") => ({
  id: `u-${name}`,
  name,
  email: `${name.toLowerCase()}@whitebank.test`,
  roleKey,
  approvalLimit: null,
  status,
});
const staff = [
  user("Paolo", "loanOfficer"),
  user("Ben", "approver"),
  user("Rina", "approver"),
  user("Marco", "opsMaker"),
  user("Lara", "opsChecker"),
  user("Leo", "tenantAdmin"),
  user("Diane", "complianceAuditor"),
  user("Former", "loanOfficer", "inactive"),
];
const service = (key: string, mode = "ok") => ({ key, port: key, mode, responses: [] });
const services = (bureau = "ok") => [
  service("bureau", bureau),
  ...["kycAml", "coreCustomer", "coreCatalogue", "eSignature", "coreBooking"].map((k) =>
    service(k),
  ),
];

type Api = {
  nextSteps?: NextStepCounts;
  list?: ApplicationSummary[];
  funnelFails?: boolean;
  bureau?: string;
};
function install({
  nextSteps = counts({}),
  list = [joel],
  funnelFails = false,
  bureau = "ok",
}: Api = {}) {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/applications/next-steps")) return json(nextSteps);
    // The previous 30 days (growth labels): 2 submitted, 50% approved, ₱100,000 booked.
    if (url.includes("/reports/origination-funnel") && url.includes(`from=${before.from}`))
      return json({
        ...funnel,
        submitted: 2,
        approvalRate: 50,
        bookedValue: "100000.00",
        paths: { ...funnel.paths, straightThroughRate: 50 },
      });
    if (url.includes("/reports/origination-funnel"))
      return funnelFails
        ? json({ type: "about:blank", title: "Error", status: 500, code: "internal" }, 500)
        : json(funnel);
    if (url.includes("/audit-events/verify"))
      return json({ intact: true, count: 25, brokenAt: null });
    if (url.endsWith("/api/audit-events")) return json(auditPage);
    if (url.endsWith("/api/applications")) return json(list);
    if (url.endsWith("/api/users")) return json(staff);
    if (url.endsWith("/api/simulated-services")) return json(services(bureau));
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}
const open = (session: Session) => renderWithProviders(<DashboardView />, { session });

afterEach(() => vi.unstubAllGlobals());

describe("Dashboard", () => {
  it("Greeting: greets Rina by the time of day and her name, with her role", () => {
    install();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T01:00:00Z")); // 09:00 in Manila
    open(sessions.rina);
    vi.useRealTimers();
    expect(
      screen.getByRole("heading", {
        name: m.greeting.morning.replace("{name}", sessions.rina.name),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.usersRoles.roles.approver.name)).toBeInTheDocument();
  });

  it("Nothing to show: a user who can only view the permission catalogue sees the note, no request", () => {
    const { fetchMock } = install();
    open({ ...sessions.viewer, permissions: ["permissions.view"] });
    expect(screen.getByRole("status")).toHaveTextContent(m.nothing.title);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Approver: approvals within your limit with 1, linking to Approvals; no offers or booking cards", async () => {
    install({ nextSteps: counts({ approvals: 1 }) });
    open(sessions.rina);
    const card = await screen.findByTestId("step-approvals");
    expect(await within(card).findByText("1")).toBeInTheDocument();
    expect(within(card).getByRole("link")).toHaveAttribute("href", "/work/approvals");
    expect(screen.queryByTestId("step-offers")).not.toBeInTheDocument();
    expect(screen.queryByTestId("step-bookings")).not.toBeInTheDocument();
  });

  it("Checker: bookings with 1 linking to Booking; failed bookings say nothing is waiting", async () => {
    install({ nextSteps: counts({ booking: 1 }) });
    open(sessions.lara);
    const bookings = await screen.findByTestId("step-bookings");
    expect(await within(bookings).findByText("1")).toBeInTheDocument();
    expect(within(bookings).getByRole("link")).toHaveAttribute("href", "/closing/booking");
    expect(
      await within(screen.getByTestId("step-failed")).findByText(m.work.nothing),
    ).toBeInTheDocument();
  });

  it("Loan officer steps: Paolo sees offers and referrals, no approvals or booking cards", () => {
    install();
    open(sessions.paolo);
    expect(screen.getByTestId("step-offers")).toBeInTheDocument();
    expect(screen.getByTestId("step-referrals")).toBeInTheDocument();
    expect(screen.getByTestId("step-withApprover")).toBeInTheDocument();
    expect(screen.queryByTestId("step-approvals")).not.toBeInTheDocument();
    expect(screen.queryByTestId("step-bookings")).not.toBeInTheDocument();
  });

  it("Funnel numbers: 3 submitted, 67% approved, 50% straight through, ₱150,000 booked, 0 in review, 1 declined", async () => {
    install();
    open(sessions.rina);
    expect(await screen.findByTestId("glance-submitted")).toHaveTextContent("3");
    expect(screen.getByTestId("glance-approved")).toHaveTextContent("67%");
    expect(screen.getByTestId("glance-stp")).toHaveTextContent("50%");
    expect(screen.getByTestId("glance-booked")).toHaveTextContent("₱150,000");
    expect(screen.getByTestId("glance-in-review")).toHaveTextContent("0");
    expect(screen.getByTestId("glance-declined")).toHaveTextContent("1");
  });

  it("Intact chain: Leo sees the chain intact with 25 events", async () => {
    install();
    open(sessions.leo);
    expect(await screen.findByTestId("audit-state")).toHaveTextContent(m.audit.intact);
    expect(screen.getByTestId("widget-audit")).toHaveTextContent("25 events recorded");
    expect(screen.queryByTestId("widget-recent")).not.toBeInTheDocument();
  });

  it("Latest activity: the four newest events with who, what, record and when, and the last event time", async () => {
    install();
    open(sessions.leo);
    const rows = await screen.findAllByTestId("audit-latest-row");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent(
      `Lara Gomez · ${messages.audit.actions.submitted} · APP-1035`,
    );
    expect(rows[0]).toHaveTextContent("2 minutes ago");
    expect(screen.getByTestId("widget-audit")).toHaveTextContent("last 2 minutes ago");
  });

  it("Newest first: Paolo's first row is Joel's reference, ₱120,000 and its status, linking to the case", async () => {
    install();
    open(sessions.paolo);
    const [row] = await screen.findAllByTestId("recent-row");
    expect(within(row!).getByRole("link", { name: "APP-1035" })).toHaveAttribute(
      "href",
      "/applications/app-joel",
    );
    expect(row).toHaveTextContent("₱120,000");
    expect(row).toHaveTextContent(messages.applications.status.signed);
  });

  it("Funnel unavailable: the origination widget shows Try again and the work cards still show", async () => {
    install({ funnelFails: true, nextSteps: counts({ approvals: 1 }) });
    open(sessions.rina);
    const widget = await screen.findByTestId("widget-origination");
    expect(
      await within(widget).findByRole("button", { name: m.loadError.retry }),
    ).toBeInTheDocument();
    expect(await within(screen.getByTestId("step-approvals")).findByText("1")).toBeInTheDocument();
  });

  it("Staff by role: Leo sees 7 active users, 1 inactive, and the count per role", async () => {
    install();
    open(sessions.leo);
    expect(await screen.findByTestId("people-totals")).toHaveTextContent(
      "7 active users · 1 inactive",
    );
    expect(screen.getByTestId("people-approver")).toHaveTextContent(
      `${messages.usersRoles.roles.approver.name}2`,
    );
    expect(screen.getByTestId("people-loanOfficer")).toHaveTextContent("1");
    expect(within(screen.getByTestId("widget-people")).getByRole("link")).toHaveAttribute(
      "href",
      "/configuration/users-roles",
    );
  });

  it("Bureau outage: the services card says all working, then marks the bureau Outage", async () => {
    install();
    const first = open(sessions.leo);
    expect(await screen.findByTestId("services-summary")).toHaveTextContent(m.services.allWorking);
    first.unmount();
    install({ bureau: "outage" });
    open(sessions.leo);
    expect(await screen.findByTestId("services-summary")).toHaveTextContent(
      "1 service simulating a failure",
    );
    expect(screen.getByTestId("service-bureau")).toHaveTextContent(
      messages.simulatedServices.modes.outage,
    );
  });

  it("shows no users or services widgets to Rina, who lacks those permissions", async () => {
    install();
    open(sessions.rina);
    await screen.findByTestId("widget-origination");
    expect(screen.queryByTestId("widget-people")).not.toBeInTheDocument();
    expect(screen.queryByTestId("widget-services")).not.toBeInTheDocument();
  });

  it("Officer's pipeline: where applications are now, and a chosen month's intake", async () => {
    install();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T04:00:00Z"));
    open(sessions.paolo);
    vi.useRealTimers();
    expect(await screen.findByTestId("pipeline-signed")).toHaveTextContent("1");
    expect(screen.getByTestId("pipeline-inReview")).toHaveTextContent("0");
    // The bar: one segment, Signed, the whole width (Joel is the only application).
    expect(screen.getByTestId("pipeline-bar-signed")).toHaveStyle({ width: "100%" });
    expect(screen.queryByTestId("pipeline-bar-declined")).not.toBeInTheDocument();
    expect(screen.getByTestId("pipeline-month")).toHaveTextContent(
      "1 submitted in November 2026 · ₱200,000 requested",
    );
    // Picking October: nothing was submitted then, so every stage is 0 and there is no bar.
    const user = userEvent.setup();
    await user.click(
      within(screen.getByTestId("widget-pipeline")).getByRole("combobox", {
        name: m.origination.month,
      }),
    );
    await user.click(await screen.findByRole("option", { name: "October 2026" }));
    expect(screen.getByTestId("pipeline-month")).toHaveTextContent(
      "Nothing submitted in October 2026",
    );
    expect(screen.getByTestId("pipeline-signed")).toHaveTextContent("0");
    expect(screen.queryByTestId("pipeline-bar")).not.toBeInTheDocument();
  });

  it("With an approver: Paolo's recommendation awaiting Rina counts 1, linking to Applications", async () => {
    const awaiting: ApplicationSummary = {
      ...joel,
      id: "app-joel-2",
      status: "recommended",
      recommendation: { outcome: "counter_offer", amount: "120000.00", by: sessions.paolo.name },
    };
    const someoneElses: ApplicationSummary = {
      ...awaiting,
      id: "app-other",
      recommendation: { outcome: "approve", amount: null, by: "Another Officer" },
    };
    install({ list: [awaiting, someoneElses] });
    open(sessions.paolo);
    const card = screen.getByTestId("step-withApprover");
    expect(await within(card).findByText("1")).toBeInTheDocument();
    expect(within(card).getByRole("link")).toHaveAttribute("href", "/applications");
  });

  it("Growth against the previous 30 days: percent for counts and money, points for rates", async () => {
    install();
    open(sessions.rina);
    expect(await screen.findByTestId("glance-submitted-change")).toHaveTextContent("+50%");
    expect(screen.getByTestId("glance-approved-change")).toHaveTextContent("+17 pts");
    expect(screen.getByTestId("glance-stp-change")).toHaveTextContent("0%");
    expect(screen.getByTestId("glance-booked-change")).toHaveTextContent("+50%");
    expect(screen.getByTestId("widget-origination")).toHaveTextContent(m.origination.vsPrevious);
  });

  it("Daily chart card: the chart is its own card, and the Origination card shows only numbers", async () => {
    install();
    open(sessions.rina);
    const daily = await screen.findByTestId("widget-daily");
    await within(daily).findByTestId("glance-chart");
    expect(daily).toHaveTextContent(m.origination.dailyTitle);
    expect(within(daily).getByTestId("glance-chart")).toHaveTextContent(m.origination.chartTitle);
    expect(
      within(screen.getByTestId("widget-origination")).queryByTestId("glance-chart"),
    ).not.toBeInTheDocument();
  });

  it("Officer's trend: Paolo, without reports.view, gets the Applications per day card from the list; Rina gets the funnel's instead", async () => {
    install();
    const first = open(sessions.paolo);
    expect(
      await within(await screen.findByTestId("widget-submissions")).findByText(
        m.origination.chartTitle,
      ),
    ).toBeInTheDocument();
    first.unmount();
    install();
    open(sessions.rina);
    await screen.findByTestId("widget-origination");
    expect(screen.queryByTestId("widget-submissions")).not.toBeInTheDocument();
  });

  it("Choosing a month: the daily chart opens on this month and reloads for the month picked", async () => {
    const { fetchMock } = install();
    open(sessions.rina);
    const [thisMonth, lastMonth] = recentMonths(manilaToday(new Date()));
    const card = await screen.findByTestId("widget-daily");
    const urls = () => fetchMock.mock.calls.map(([u]) => String(u));
    expect(urls()).toContain(
      `/api/reports/origination-funnel?from=${thisMonth}-01&to=${manilaToday(new Date())}`,
    );
    const user = userEvent.setup();
    await user.click(within(card).getByRole("combobox", { name: m.origination.month }));
    await user.click(await screen.findByRole("option", { name: monthName(lastMonth!) }));
    await waitFor(() =>
      expect(urls()).toContain(
        `/api/reports/origination-funnel?from=${lastMonth}-01&to=${monthPeriod(lastMonth!, "9999-12-31").to}`,
      ),
    );
    // The card now names the month picked.
    expect(within(card).getByRole("combobox", { name: m.origination.month })).toHaveTextContent(
      monthName(lastMonth!),
    );
  });

  it("Outages handled: Diane sees decisions made during outages, where they went, and retries", async () => {
    install();
    open(sessions.diane);
    const card = await screen.findByTestId("widget-outages");
    const decisions = await within(card).findByTestId("outages-decisions");
    expect(decisions).toHaveTextContent("4 decisions made while a service was down");
    expect(decisions).toHaveTextContent("4 sent to a person");
    expect(decisions).toHaveTextContent("0 declined");
    expect(within(card).getByTestId("outages-bureau")).toHaveTextContent(
      `${messages.simulatedServices.services.bureau.name}3`,
    );
    expect(within(card).getByTestId("outages-booking")).toHaveTextContent(
      "4 failures3 of 3 cases went through on retry",
    );
    expect(within(card).getByTestId("outages-signature")).toHaveTextContent("No failures");
    // Its own month picker: picking last month reads that month's summary.
    const [, lastMonth] = recentMonths(manilaToday(new Date()));
    const user = userEvent.setup();
    await user.click(within(card).getByRole("combobox", { name: m.origination.month }));
    await user.click(await screen.findByRole("option", { name: monthName(lastMonth!) }));
    expect(within(card).getByRole("combobox", { name: m.origination.month })).toHaveTextContent(
      monthName(lastMonth!),
    );
  });

  it("shows no outage card to Paolo, who has no reports.view", async () => {
    install();
    open(sessions.paolo);
    await screen.findByTestId("widget-pipeline");
    expect(screen.queryByTestId("widget-outages")).not.toBeInTheDocument();
  });

  it("Approver steps: Ben sees Joel's ₱120,000 case above his limit, and the referral coming up", async () => {
    const counterOffer: ApplicationSummary = {
      ...joel,
      id: "app-awaiting",
      status: "recommended",
      recommendation: { outcome: "counter_offer", amount: "120000.00", by: sessions.paolo.name },
      approvedTerms: null,
    };
    const referred: ApplicationSummary = {
      ...joel,
      id: "app-referred",
      status: "referred",
      approvedTerms: null,
    };
    install({ list: [counterOffer, referred] });
    const first = open(sessions.ben);
    expect(await within(screen.getByTestId("step-aboveLimit")).findByText("1")).toBeInTheDocument();
    expect(within(screen.getByTestId("step-aboveLimit")).getByRole("link")).toHaveAttribute(
      "href",
      "/work/approvals",
    );
    expect(await within(screen.getByTestId("step-comingUp")).findByText("1")).toBeInTheDocument();
    first.unmount();
    // Rina's ₱1,000,000 limit covers it: nothing above her limit.
    install({ list: [counterOffer, referred] });
    open(sessions.rina);
    expect(
      await within(screen.getByTestId("step-aboveLimit")).findByText(m.work.nothing),
    ).toBeInTheDocument();
  });

  it("Operations steps: Marco sees the booking he requested waiting for the checker", async () => {
    const booking = {
      status: "requested" as const,
      disbursementAccount: "009876543210",
      requestedBy: sessions.marco.name,
      checkedBy: null,
      coreAccountNumber: null,
      disbursementReference: null,
      failureReason: null,
      bookedAt: null,
    };
    const mine: ApplicationSummary = {
      ...joel,
      id: "app-req",
      status: "booking_requested",
      booking,
    };
    const someoneElses: ApplicationSummary = {
      ...mine,
      id: "app-other",
      booking: { ...booking, requestedBy: "Another Maker" },
    };
    install({ list: [mine, someoneElses] });
    open(sessions.marco);
    const card = screen.getByTestId("step-withChecker");
    expect(await within(card).findByText("1")).toBeInTheDocument();
    expect(within(card).getByRole("link")).toHaveAttribute("href", "/closing/booking");
    expect(screen.queryByTestId("step-disbursedMonth")).not.toBeInTheDocument();
  });

  it("Pipeline in booking: notes how many of the month's bookings failed", async () => {
    const failed: ApplicationSummary = { ...joel, id: "app-failed", status: "booking_failed" };
    install({ list: [failed] });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T04:00:00Z"));
    open(sessions.paolo);
    vi.useRealTimers();
    const tile = await screen.findByTestId("pipeline-booking");
    expect(tile).toHaveTextContent("1");
    expect(tile).toHaveTextContent("1 failed");
  });
});

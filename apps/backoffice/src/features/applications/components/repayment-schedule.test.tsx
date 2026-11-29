// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import type { Session } from "@/lib/session/types";
import { renderWithProviders, sessions } from "../../../test/render";
import type { ApplicationDetailDto } from "../api";
import { mariaBooked, mariaSchedule, mariaSigned, mockSchedule } from "../mock-data";
import { scheduleQuery } from "../queries";
import type { RepaymentSchedule } from "../types";
import { ApplicationDetailView } from "./application-detail-view";

const m = messages.applications.detail;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
  });

/** The case and its schedule behind the proxy; `schedules` answers each schedule request in turn. */
function install(dto: ApplicationDetailDto, schedules: (RepaymentSchedule | number)[] = []) {
  const queue = [...schedules];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input).replace(/^\/api/, "");
    if (path === `/applications/${dto.id}/schedule`) {
      const next = queue.length > 1 ? queue.shift()! : queue[0];
      if (typeof next === "number")
        return json(next, { code: "core_unavailable", status: next, title: "x", detail: "x" });
      return json(200, next);
    }
    if (path === `/applications/${dto.id}`) return json(200, dto);
    return json(404, { code: "not_found", status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}
const scheduleCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/schedule")).length;

const open = async (dto: ApplicationDetailDto, session: Session = sessions.lara) => {
  renderWithProviders(<ApplicationDetailView id={dto.id} />, { session });
  await screen.findByTestId("decision");
};

afterEach(() => vi.unstubAllGlobals());

describe("Repayment schedule tab", () => {
  it("Lara opens the schedule: 24 × ₱8,050.00, totals, and it reconciles with the signed terms", async () => {
    const { fetchMock } = install(mariaBooked, [mariaSchedule]);
    await open(mariaBooked);
    // Read from core only when the tab opens.
    expect(scheduleCalls(fetchMock)).toBe(0);
    await userEvent.setup().click(screen.getByRole("tab", { name: m.tabs.schedule }));
    const table = await screen.findByTestId("schedule-table");
    expect(within(table).getAllByTestId(/^instalment-/)).toHaveLength(24);
    expect(screen.getByTestId("instalment-1")).toHaveTextContent(
      "Dec 28, 2026₱8,050.00₱6,250.00₱1,800.00₱143,750.00",
    );
    expect(screen.getByTestId("instalment-24")).toHaveTextContent("Nov 28, 2028");
    expect(screen.getByTestId("schedule-totals")).toHaveTextContent(
      "₱193,200.00₱150,000.00₱43,200.00",
    );
    expect(screen.getByTestId("schedule-reconciliation")).toHaveTextContent(
      `${m.schedule.reconciled} 24 × ₱8,050.00 = ₱193,200.00 = ₱150,000.00 principal + ₱43,200.00 interest.`,
    );
    expect(screen.getByTestId("schedule")).toHaveTextContent(
      "From core banking · loan account LN-00000001",
    );
    expect(scheduleCalls(fetchMock)).toBe(1);
  });

  it("No tab before booking", async () => {
    const { fetchMock } = install(mariaSigned);
    await open(mariaSigned);
    expect(screen.queryByRole("tab", { name: m.tabs.schedule })).not.toBeInTheDocument();
    expect(scheduleCalls(fetchMock)).toBe(0);
  });

  it("Core unavailable on the page: says so, and Try again loads the schedule once core answers", async () => {
    install(mariaBooked, [503, mariaSchedule]);
    await open(mariaBooked);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.schedule }));
    const alert = await screen.findByTestId("schedule-unavailable");
    expect(alert).toHaveTextContent(m.schedule.unavailable);
    await user.click(within(alert).getByRole("button", { name: m.schedule.retry }));
    expect(await screen.findByTestId("schedule-table")).toBeInTheDocument();
  });

  it("marks Joel's last instalment as the rounding one", async () => {
    const joel = {
      ...mockSchedule(120000, 36, "5253.33", [2026, 12, 29]),
      accountNumber: "LN-00000002",
    };
    expect(joel.instalments[35]).toMatchObject({ principal: "3333.45", interest: "1919.88" });
    install(mariaBooked, [joel]);
    await open(mariaBooked);
    await userEvent.setup().click(screen.getByRole("tab", { name: m.tabs.schedule }));
    const last = await screen.findByTestId("instalment-36");
    expect(last).toHaveTextContent(m.schedule.roundingTag);
    expect(last).toHaveTextContent("₱5,253.33₱3,333.45₱1,919.88₱0.00");
    expect(screen.getByTestId("instalment-35")).not.toHaveTextContent(m.schedule.roundingTag);
    expect(screen.getByTestId("schedule-totals")).toHaveTextContent(
      "₱189,119.88₱120,000.00₱69,119.88",
    );
  });

  it("warns when core's schedule does not reconcile with the signed terms", async () => {
    install(mariaBooked, [{ ...mariaSchedule, reconciled: false }]);
    await open(mariaBooked);
    await userEvent.setup().click(screen.getByRole("tab", { name: m.tabs.schedule }));
    expect(await screen.findByTestId("schedule-reconciliation")).toHaveTextContent(
      m.schedule.notReconciled,
    );
  });
});

describe("scheduleQuery", () => {
  it("reads the schedule endpoint and never retries a core outage by itself", () => {
    const q = scheduleQuery("a-1");
    expect(q.queryKey).toEqual(["applications", "schedule", "a-1"]);
    expect(q.retry).toBe(false);
  });
});

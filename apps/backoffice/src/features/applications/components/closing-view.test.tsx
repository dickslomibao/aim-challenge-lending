// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import {
  joelRecommended,
  joelReferred,
  mariaApproved,
  mariaBooked,
  mariaBookingFailed,
  mariaRequested,
  mariaSigned,
  toSummaryDto,
} from "../mock-data";
import { navigation } from "@/test/navigation";
import { pagedApplications } from "../test-paging";
import { ClosingView } from "./closing-view";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));
const push = navigation.push;

const m = messages.closing;

// Distinct ids and references so several states can be listed at once.
const rows = [
  { ...mariaApproved, id: "a-1", reference: "APP-1001" },
  { ...joelReferred, id: "a-2", reference: "APP-1002" },
  { ...mariaSigned, id: "a-3", reference: "APP-1003" },
  { ...mariaRequested, id: "a-4", reference: "APP-1004" },
  { ...mariaBooked, id: "a-5", reference: "APP-1005" },
  { ...mariaBookingFailed, id: "a-6", reference: "APP-1006" },
  { ...joelRecommended, id: "a-7", reference: "APP-1007" },
].map(toSummaryDto);

/** The paged GET /applications?status=…, filtered like the API. */
function installList(data = rows, authorityLimit: string | null = null) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const body = pagedApplications(data, new URL(String(input), "http://test"), authorityLimit);
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

beforeEach(() => navigation.reset("/closing"));
afterEach(() => vi.unstubAllGlobals());

describe("Closing and booking", () => {
  it("Booking lists signed and requested cases with whose turn it is", async () => {
    const { fetchMock } = installList();
    renderWithProviders(<ClosingView list="booking" />, { session: sessions.marco });
    expect(await screen.findByTestId("closing-row-APP-1003")).toHaveTextContent(m.next.request);
    expect(screen.getByTestId("closing-row-APP-1004")).toHaveTextContent(
      "Book and disburse (checker, not Marco Bautista)",
    );
    for (const ref of ["APP-1001", "APP-1002", "APP-1005", "APP-1006"])
      expect(screen.queryByTestId(`closing-row-${ref}`)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/applications?status=signed%2Cbooking_requested&page=1&pageSize=10",
      expect.anything(),
    );
  });

  it("Disbursements shows the loan account, reference and destination", async () => {
    installList();
    renderWithProviders(<ClosingView list="disbursements" />, { session: sessions.lara });
    const row = await screen.findByTestId("closing-row-APP-1005");
    expect(row).toHaveTextContent("LN-00000001");
    expect(row).toHaveTextContent("DSB-00000001");
    // The destination account is masked; the eye shows it without opening the row.
    expect(row).toHaveTextContent("****7890");
    expect(row).not.toHaveTextContent("001234567890");
    push.mockClear();
    await userEvent
      .setup()
      .click(
        within(row).getByRole("button", { name: messages.applications.nextStep.account.show }),
      );
    expect(row).toHaveTextContent("001234567890");
    expect(push).not.toHaveBeenCalled();
  });

  it("Booking exceptions shows the reason and where it failed; a row opens the case", async () => {
    installList();
    renderWithProviders(<ClosingView list="exceptions" />, { session: sessions.lara });
    const row = await screen.findByTestId("closing-row-APP-1006");
    expect(row).toHaveTextContent(m.reason.timeout);
    expect(row).toHaveTextContent(m.step.account);
    expect(row).toHaveTextContent("Marco Bautista · Lara Gomez");
    await userEvent.setup().click(row);
    expect(push).toHaveBeenCalledWith("/applications/a-6");
  });

  it("Approvals list: Joel's ₱120,000 recommendation by Paolo, within Rina's limit", async () => {
    const { fetchMock } = installList();
    renderWithProviders(<ClosingView list="approvals" />, { session: sessions.rina });
    const row = await screen.findByTestId("closing-row-APP-1007");
    expect(row).toHaveTextContent("₱120,000");
    expect(row).toHaveTextContent("Paolo Tan");
    expect(row).toHaveTextContent(m.limit.within);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/applications?status=recommended&page=1&pageSize=10",
      expect.anything(),
    );
    await userEvent.setup().click(row);
    expect(push).toHaveBeenCalledWith("/applications/a-7");
  });

  it("marks a recommendation above Ben's limit", async () => {
    installList();
    renderWithProviders(<ClosingView list="approvals" />, { session: sessions.ben });
    expect(await screen.findByTestId("closing-row-APP-1007")).toHaveTextContent(m.limit.above);
  });

  it("Work queues lists referred cases", async () => {
    const { fetchMock } = installList();
    renderWithProviders(<ClosingView list="queues" />, { session: sessions.paolo });
    expect(await screen.findByTestId("closing-row-APP-1002")).toHaveTextContent("Joel Reyes");
    expect(screen.queryByTestId("closing-row-APP-1007")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/applications?status=referred&page=1&pageSize=10",
      expect.anything(),
    );
  });

  it("says when a list is empty", async () => {
    installList([]);
    renderWithProviders(<ClosingView list="exceptions" />, { session: sessions.lara });
    expect(await screen.findByText(m.exceptions.empty)).toBeInTheDocument();
  });

  it("shows no access without application.view and loads nothing", () => {
    const { fetchMock } = installList();
    renderWithProviders(<ClosingView list="booking" />, { session: sessions.leo });
    expect(screen.getByText(messages.applications.noAccess.title)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

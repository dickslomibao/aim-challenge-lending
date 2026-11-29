// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import {
  joelReferred,
  mariaApproved,
  mariaBooked,
  mariaBookingFailed,
  mariaRequested,
  mariaSigned,
  toSummaryDto,
} from "../mock-data";
import { ClosingView } from "./closing-view";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const m = messages.closing;

// Distinct ids and references so several states can be listed at once.
const rows = [
  { ...mariaApproved, id: "a-1", reference: "APP-1001" },
  { ...joelReferred, id: "a-2", reference: "APP-1002" },
  { ...mariaSigned, id: "a-3", reference: "APP-1003" },
  { ...mariaRequested, id: "a-4", reference: "APP-1004" },
  { ...mariaBooked, id: "a-5", reference: "APP-1005" },
  { ...mariaBookingFailed, id: "a-6", reference: "APP-1006" },
].map(toSummaryDto);

/** GET /applications?status=… filtered like the API. */
function installList(data = rows) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://test");
    const statuses = url.searchParams.get("status")?.split(",") ?? [];
    const body = statuses.length ? data.filter((r) => statuses.includes(r.status)) : data;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockClear();
});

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
      "/api/applications?status=signed,booking_requested",
      expect.anything(),
    );
  });

  it("Disbursements shows the loan account, reference and destination", async () => {
    installList();
    renderWithProviders(<ClosingView list="disbursements" />, { session: sessions.lara });
    const row = await screen.findByTestId("closing-row-APP-1005");
    expect(row).toHaveTextContent("LN-00000001");
    expect(row).toHaveTextContent("DSB-00000001");
    expect(row).toHaveTextContent("001234567890");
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

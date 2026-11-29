// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import type { ApplicationDetailDto } from "../api";
import {
  joelReferred,
  mariaApproved,
  mariaBooked,
  mariaBookingFailed,
  mariaRequested,
  mariaSigned,
} from "../mock-data";
import { ApplicationDetailView } from "./application-detail-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const m = messages.applications.nextStep;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
  });

/**
 * One application behind the `/api/*` proxy. A step POST answers `steps[path]`: either the next
 * state of the application (200) or a problem (status + code); success also changes what GET
 * returns, like the API.
 */
function installCase(
  current: ApplicationDetailDto,
  steps: Record<string, ApplicationDetailDto | { status: number; code: string }> = {},
) {
  let state = current;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, "");
    if (init?.method === "POST") {
      const step = path.replace(`/applications/${state.id}`, "");
      const next = steps[step];
      if (!next) return json(500, { code: "internal", status: 500 });
      if ("code" in next)
        return json(next.status, { ...next, title: next.code, detail: next.code });
      state = next;
      return json(200, state);
    }
    if (path === `/applications/${state.id}`) return json(200, state);
    return json(404, { code: "not_found", status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

const open = async (dto: ApplicationDetailDto, session = sessions.paolo) => {
  renderWithProviders(<ApplicationDetailView id={dto.id} />, { session });
  await screen.findByTestId("decision");
};

beforeEach(() => Object.values(toast).forEach((fn) => fn.mockClear()));
afterEach(() => vi.unstubAllGlobals());

describe("Next step on the application page", () => {
  it("shows the disclosure with the total cost of credit for an approved offer", async () => {
    installCase(mariaApproved);
    await open(mariaApproved);
    expect(screen.getByRole("heading", { name: m.title })).toBeInTheDocument();
    const disclosure = screen.getByTestId("disclosure");
    // Whole pesos display without centavos (lib/money/format.ts).
    expect(disclosure).toHaveTextContent("Monthly repayment₱8,050");
    expect(disclosure).toHaveTextContent("Total interest₱43,200");
    expect(disclosure).toHaveTextContent("Total repayable₱193,200");
    expect(disclosure).toHaveTextContent("1.20% a month (add-on)");
  });

  it("Officer sends for e-signature: retries a failed automatic send; the page then shows Signed and the agreement", async () => {
    const { fetchMock } = installCase(mariaApproved, { "/signature": mariaSigned });
    await open(mariaApproved);
    // An approved case means the automatic send on approval failed.
    expect(screen.getByTestId("sign-failed")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.sign.retry }));
    const dialog = await screen.findByRole("alertdialog", { name: m.sign.retryTitle });
    await user.click(within(dialog).getByRole("button", { name: m.sign.retry }));

    const agreement = await screen.findByTestId("agreement");
    expect(agreement).toHaveTextContent("ENV-000001");
    expect(agreement).toHaveTextContent("Signed byMaria Santos (borrower)");
    expect(agreement).toHaveTextContent(`Sent by${m.agreement.sentAutomatically}`);
    expect(screen.getByTestId("history")).toHaveTextContent(
      "Accepted and e-signed by Maria Santos (borrower)",
    );
    const history = screen.getByTestId("history");
    expect(history).toHaveTextContent(messages.applications.detail.events.sentAutomatically);
    expect(history).toHaveTextContent("Email link to maria.santos@example.test");
    expect(agreement).toHaveTextContent("Sent viaEmail link · maria.santos@example.test");
    expect(screen.getAllByText(messages.applications.status.signed).length).toBeGreaterThan(0);
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/applications/a-1001/signature",
    )!;
    expect(JSON.parse(String(init?.body))).toEqual({ channel: "email" });
  });

  it("sends by the channel chosen in the modal and shows where the link goes", async () => {
    const { fetchMock } = installCase(mariaApproved, { "/signature": mariaSigned });
    await open(mariaApproved);
    const user = userEvent.setup();
    // The channel picker lives in the retry modal, not on the page.
    expect(screen.queryByLabelText(m.sign.channel)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: m.sign.retry }));
    const dialog = await screen.findByRole("alertdialog", { name: m.sign.retryTitle });
    expect(within(dialog).getByTestId("signature-destination")).toHaveTextContent(
      "maria.santos@example.test",
    );
    await user.click(within(dialog).getByLabelText(m.sign.channel));
    await user.click(
      await screen.findByRole("option", { name: messages.applications.channels.sms }),
    );
    expect(within(dialog).getByTestId("signature-destination")).toHaveTextContent(
      "+63 917 555 0101",
    );
    await user.click(within(dialog).getByRole("button", { name: m.sign.retry }));
    await screen.findByTestId("agreement");
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/applications/a-1001/signature",
    )!;
    expect(JSON.parse(String(init?.body))).toEqual({ channel: "sms" });
  });

  it("keeps the offer and shows a toast when e-signature is unavailable", async () => {
    installCase(mariaApproved, { "/signature": { status: 503, code: "esign_unavailable" } });
    await open(mariaApproved);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.sign.retry }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: m.sign.retry }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(m.toast.unavailable));
    expect(screen.getByTestId("disclosure")).toBeInTheDocument();
  });

  it("shows no e-sign button to loan operations", async () => {
    installCase(mariaApproved);
    await open(mariaApproved, sessions.marco);
    expect(screen.queryByRole("button", { name: m.sign.action })).not.toBeInTheDocument();
    expect(screen.getByTestId("next-step")).toHaveTextContent(m.sign.waiting);
  });

  it("has no next step for a declined case", async () => {
    const declined: ApplicationDetailDto = {
      ...joelReferred,
      status: "declined",
      decision: { ...joelReferred.decision, outcome: "declined" },
    };
    installCase(declined);
    await open(declined);
    expect(screen.queryByTestId("next-step")).not.toBeInTheDocument();
  });

  it("maker requests booking from a confirmation, to the borrower's chosen account", async () => {
    const { fetchMock } = installCase(mariaSigned, { "/booking": mariaRequested });
    await open(mariaSigned, sessions.marco);
    const user = userEvent.setup();
    expect(screen.getByTestId("next-step")).toHaveTextContent(m.request.checkTerms);
    expect(screen.getByTestId("check-account")).toHaveTextContent(m.request.checkAccount);
    // Actions on the right, the agreement on the left.
    expect(
      within(screen.getByTestId("step-actions")).getByRole("button", { name: m.request.action }),
    ).toBeInTheDocument();
    expect(within(screen.getByTestId("step-context")).getByTestId("agreement")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: m.request.action }));
    const dialog = await screen.findByRole("alertdialog", { name: m.request.confirmTitle });
    // Nothing to type: the account is the one the borrower chose, shown masked.
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent("Maria Santos's account once a second person checks");
    expect(within(dialog).getByTestId("masked-account")).toHaveTextContent("****7890");
    expect(dialog).not.toHaveTextContent("001234567890");
    await user.click(within(dialog).getByRole("button", { name: m.request.action }));
    expect(await screen.findByTestId("maker-note")).toHaveTextContent(m.release.makerNote);
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/applications/a-1001/booking",
    )!;
    expect(JSON.parse(String(init?.body))).toEqual({});
  });

  it("no disbursement account on file: the checklist says so and booking can't be requested", async () => {
    const noAccount: ApplicationDetailDto = {
      ...mariaSigned,
      applicant: { ...mariaSigned.applicant, disbursementAccount: null },
    };
    installCase(noAccount);
    await open(noAccount, sessions.marco);
    expect(screen.getByTestId("check-account")).toHaveTextContent(m.request.noAccount);
    expect(screen.queryByRole("button", { name: m.request.action })).not.toBeInTheDocument();
  });

  it("Masked disbursement account: ****7890 in the booking details, the eye shows it in full", async () => {
    installCase(mariaRequested);
    await open(mariaRequested, sessions.lara);
    const context = screen.getByTestId("step-context");
    const account = within(context).getByTestId("masked-account");
    expect(account).toHaveTextContent("****7890");
    expect(screen.getByTestId("next-step")).not.toHaveTextContent("001234567890");
    const user = userEvent.setup();
    await user.click(within(context).getByRole("button", { name: m.account.show }));
    expect(account).toHaveTextContent("001234567890");
    await user.click(within(context).getByRole("button", { name: m.account.hide }));
    expect(account).toHaveTextContent("****7890");
  });

  it("Maker sees who must check: no Book and disburse for the person who requested it", async () => {
    installCase(mariaRequested);
    await open(mariaRequested, sessions.marco);
    expect(screen.queryByRole("button", { name: m.release.action })).not.toBeInTheDocument();
    expect(screen.getByTestId("maker-note")).toHaveTextContent(m.release.makerNote);
    // The booking details mask the disbursement account; the eye shows it in full.
    const context = screen.getByTestId("step-context");
    const account = within(context).getByTestId("masked-account");
    expect(account).toHaveTextContent("****7890");
    expect(context).not.toHaveTextContent("001234567890");
    await userEvent.setup().click(within(context).getByRole("button", { name: m.account.show }));
    expect(account).toHaveTextContent("001234567890");
  });

  it("checker books and disburses; the page then shows the loan account", async () => {
    installCase(mariaRequested, { "/booking/release": mariaBooked });
    await open(mariaRequested, sessions.lara);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.release.action }));
    const dialog = await screen.findByRole("alertdialog");
    // The disbursement account is masked; the eye button shows it in full and hides it again.
    const account = within(dialog).getByTestId("masked-account");
    expect(account).toHaveTextContent("****7890");
    expect(dialog).not.toHaveTextContent("001234567890");
    await user.click(within(dialog).getByRole("button", { name: m.account.show }));
    expect(account).toHaveTextContent("001234567890");
    expect(within(dialog).getByRole("button", { name: m.account.hide })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(within(dialog).getByRole("button", { name: m.account.hide }));
    expect(account).toHaveTextContent("****7890");
    await user.click(within(dialog).getByRole("button", { name: m.release.action }));
    expect(await screen.findByTestId("booked")).toHaveTextContent("LN-00000001");
  });

  it("shows the core failure with a retry for checkers", async () => {
    installCase(mariaBookingFailed, { "/booking/release": mariaBooked });
    await open(mariaBookingFailed, sessions.lara);
    expect(screen.getByTestId("booking-failed")).toHaveTextContent(m.release.failed.timeout);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.release.retry }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: m.release.retry,
      }),
    );
    expect(await screen.findByTestId("booked")).toBeInTheDocument();
  });

  it("Core outage is visible: says core banking was unavailable, with a retry for checkers", async () => {
    const outage: ApplicationDetailDto = {
      ...mariaBookingFailed,
      booking: { ...mariaBookingFailed.booking!, failureReason: "outage" },
    };
    installCase(outage);
    await open(outage, sessions.lara);
    expect(screen.getByTestId("booking-failed")).toHaveTextContent(m.release.failed.outage);
    expect(screen.getByRole("button", { name: m.release.retry })).toBeInTheDocument();
  });

  it("Channel recorded: an SMS send shows the number on the agreement and in the history", async () => {
    const bySms: ApplicationDetailDto = {
      ...mariaSigned,
      agreement: { ...mariaSigned.agreement!, channel: "sms", sentTo: "+63 917 555 0101" },
      history: mariaSigned.history.map((e) =>
        e.action === "sent_for_signature"
          ? { ...e, detail: { channel: "sms", to: "+63 917 555 0101", automatic: true } }
          : e,
      ),
    };
    installCase(bySms);
    await open(bySms, sessions.marco);
    expect(screen.getByTestId("agreement")).toHaveTextContent(
      "Sent viaSMS link · +63 917 555 0101",
    );
    const history = screen.getByTestId("history");
    expect(history).toHaveTextContent(
      `${messages.applications.detail.events.sentAutomatically}SMS link to +63 917 555 0101System`,
    );
    expect(history).toHaveTextContent("Accepted and e-signed by Maria Santos (borrower)");
  });

  it("Booked loan: account number, disbursement reference and history", async () => {
    installCase(mariaBooked);
    await open(mariaBooked);
    const booked = screen.getByTestId("booked");
    expect(booked).toHaveTextContent("LN-00000001");
    expect(booked).toHaveTextContent("DSB-00000001");
    expect(booked).toHaveTextContent("Lara Gomez");
    expect(screen.getAllByText("Disbursed").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: m.doneTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: m.title })).not.toBeInTheDocument();
    expect(screen.getByTestId("next-step")).toHaveTextContent("₱150,000 disbursed");
    expect(screen.getByTestId("history")).toHaveTextContent(
      messages.applications.detail.events.booked,
    );
  });
});

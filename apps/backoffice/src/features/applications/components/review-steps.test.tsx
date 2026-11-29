// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import type { Session } from "@/lib/session/types";
import { renderWithProviders, sessions } from "../../../test/render";
import type { ApplicationDetailDto } from "../api";
import {
  joelRecommended,
  joelReferred,
  joelReturned,
  joelRound2,
  mockReviewReasons,
} from "../mock-data";
import { ApplicationDetailView } from "./application-detail-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const review = messages.applications.nextStep.review;
const approval = messages.applications.nextStep.approval;
const outcomes = messages.applications.outcomes;
const items = messages.applications.infoItems;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
  });

/** One case behind the proxy; a step POST answers `steps[path]` (next state or a problem). */
function installCase(
  current: ApplicationDetailDto,
  steps: Record<string, ApplicationDetailDto | { status: number; code: string }> = {},
) {
  let state = current;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, "");
    if (path === "/applications/review-reasons") return json(200, mockReviewReasons);
    if (init?.method === "POST") {
      const next = steps[path.replace(`/applications/${state.id}`, "")];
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

const bodyOf = (fetchMock: ReturnType<typeof vi.fn>, suffix: string) => {
  const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith(suffix));
  return call ? (JSON.parse(String((call[1] as RequestInit).body)) as unknown) : undefined;
};

const open = async (dto: ApplicationDetailDto, session: Session = sessions.paolo) => {
  renderWithProviders(<ApplicationDetailView id={dto.id} />, { session });
  await screen.findByTestId("decision");
};

beforeEach(() => Object.values(toast).forEach((fn) => fn.mockClear()));
afterEach(() => {
  vi.unstubAllGlobals();
  // Undo spies (e.g. the panel width) even when a test fails before restoring them.
  vi.restoreAllMocks();
});

describe("Referral review", () => {
  it("Joel's referral is reviewable: triggers, information actions and the recommendation form", async () => {
    installCase(joelReferred);
    await open(joelReferred);
    const triggers = screen.getByTestId("review-triggers");
    expect(triggers).toHaveTextContent("REF_GREY_ZONE");
    expect(triggers).toHaveTextContent("Thin bureau file: under 12 months of history.");
    expect(screen.getByRole("button", { name: review.info.request })).toBeInTheDocument();
    // Information and recommendation sit in the right-hand column, the context on the left.
    const actions = screen.getByTestId("step-actions");
    // The action side opens with what this step asks of the officer.
    const header = messages.applications.nextStep.actionsHeader.review;
    expect(within(actions).getByRole("heading", { name: header.title })).toBeInTheDocument();
    expect(actions).toHaveTextContent(header.description);
    expect(within(actions).getByRole("button", { name: review.info.request })).toBeInTheDocument();
    for (const o of ["approve", "counter_offer", "decline"] as const)
      expect(within(actions).getByRole("button", { name: outcomes[o] })).toBeInTheDocument();
    expect(
      within(screen.getByTestId("step-context")).getByTestId("review-triggers"),
    ).toBeInTheDocument();
  });

  it("Approver reads the review without the information actions or the form", async () => {
    installCase(joelReferred);
    await open(joelReferred, sessions.rina);
    expect(screen.getByTestId("review-triggers")).toHaveTextContent("REF_THIN_FILE");
    expect(screen.queryByRole("button", { name: review.info.request })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: review.info.received })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: outcomes.counter_offer })).not.toBeInTheDocument();
    expect(screen.getByTestId("review-read-only")).toHaveTextContent(review.readOnly);
    // The heading stays; the officer's instructions do not show for the approver.
    const header = messages.applications.nextStep.actionsHeader.review;
    const actions = screen.getByTestId("step-actions");
    expect(within(actions).getByRole("heading", { name: header.title })).toBeInTheDocument();
    expect(actions).not.toHaveTextContent(header.description);
  });

  it("Non-reviewer sees who acts next", async () => {
    installCase(joelReferred);
    await open(joelReferred, sessions.marco);
    expect(screen.getByTestId("review-waiting")).toHaveTextContent(review.waiting);
    expect(screen.queryByRole("button", { name: review.info.request })).not.toBeInTheDocument();
  });

  it("requests documents by ticking them in a modal, no text input", async () => {
    const { fetchMock } = installCase(joelReferred, { "/info-requests": joelReferred });
    await open(joelReferred);
    const user = userEvent.setup();
    expect(screen.getByRole("button", { name: review.info.received })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: review.info.request }));
    const dialog = await screen.findByRole("alertdialog", { name: review.info.requestTitle });
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    const action = within(dialog).getByRole("button", { name: review.info.requestAction });
    expect(action).toBeDisabled();
    await user.click(within(dialog).getByRole("checkbox", { name: items.bank_statements_3m }));
    await user.click(within(dialog).getByRole("checkbox", { name: items.payslips_3m }));
    await user.click(action);
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/info-requests")).toEqual({
        items: ["bank_statements_3m", "payslips_3m"],
      }),
    );
  });

  it("records what arrived, from what is outstanding, with the verified income", async () => {
    const requested: ApplicationDetailDto = {
      ...joelReferred,
      infoRequests: [
        {
          item: "bank_statements_3m",
          requestedAt: "2026-11-28T03:00:00.000Z",
          requestedBy: { id: "u-paolo", name: "Paolo Tan" },
          receivedAt: null,
          receivedBy: null,
        },
      ],
    };
    const { fetchMock } = installCase(requested, { "/info-received": requested });
    await open(requested);
    expect(screen.getByTestId("info-requests")).toHaveTextContent(items.bank_statements_3m);
    expect(screen.getByTestId("info-requests")).toHaveTextContent(review.info.outstanding);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: review.info.received }));
    const dialog = await screen.findByRole("alertdialog", { name: review.info.receivedTitle });
    // Only the outstanding document is offered.
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    await user.click(within(dialog).getByRole("checkbox", { name: items.bank_statements_3m }));
    await user.type(within(dialog).getByLabelText(review.info.income), "60000");
    await user.click(within(dialog).getByRole("button", { name: review.info.receivedAction }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/info-received")).toEqual({
        items: ["bank_statements_3m"],
        verifiedMonthlyIncome: "60000",
      }),
    );
  });

  it("Officer recommends from the page: the Counter-offer modal, ₱120,000 / 36 months", async () => {
    const { fetchMock } = installCase(joelReferred, { "/recommendation": joelRecommended });
    await open(joelReferred);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: outcomes.counter_offer }));
    const dialog = await screen.findByRole("alertdialog", {
      name: review.recommend.dialog.counter_offer.title,
    });
    await user.type(within(dialog).getByLabelText(review.recommend.amount), "120000");
    await user.type(within(dialog).getByLabelText(review.recommend.tenor), "36");
    await user.click(within(dialog).getByLabelText(review.recommend.reason));
    await user.click(await screen.findByRole("option", { name: /CO_THIN_FILE_LIMIT/ }));
    await user.type(within(dialog).getByLabelText(review.recommend.note), "Thin file");
    await user.click(within(dialog).getByRole("button", { name: review.recommend.action }));
    expect(await screen.findByTestId("recommendation")).toHaveTextContent("₱5,253.33");
    expect(bodyOf(fetchMock, "/recommendation")).toEqual({
      outcome: "counter_offer",
      amount: "120000",
      tenorMonths: 36,
      reasonCode: "CO_THIN_FILE_LIMIT",
      note: "Thin file",
    });
  });

  it("names the missing fields in the modal before sending", async () => {
    const { fetchMock } = installCase(joelReferred);
    await open(joelReferred);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: outcomes.counter_offer }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: review.recommend.action }));
    expect(within(dialog).getByText(review.recommend.errors.amount)).toBeInTheDocument();
    expect(within(dialog).getByText(review.recommend.errors.reason)).toBeInTheDocument();
    expect(within(dialog).getByText(review.recommend.errors.note)).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/recommendation")).toBeUndefined();
  });

  it("Approve as requested asks only for an override reason and a note", async () => {
    const { fetchMock } = installCase(joelReferred, { "/recommendation": joelRecommended });
    await open(joelReferred);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: outcomes.approve }));
    const dialog = await screen.findByRole("alertdialog", {
      name: review.recommend.dialog.approve.title,
    });
    expect(within(dialog).queryByLabelText(review.recommend.amount)).not.toBeInTheDocument();
    await user.click(within(dialog).getByLabelText(review.recommend.reason));
    expect(await screen.findByRole("option", { name: /OVR_INCOME_VERIFIED/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /CO_THIN_FILE_LIMIT/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /OVR_INCOME_VERIFIED/ }));
    await user.type(within(dialog).getByLabelText(review.recommend.note), "Income verified");
    await user.click(within(dialog).getByRole("button", { name: review.recommend.action }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/recommendation")).toEqual({
        outcome: "approve",
        reasonCode: "OVR_INCOME_VERIFIED",
        note: "Income verified",
      }),
    );
  });

  it("Decline offers only decline reasons", async () => {
    installCase(joelReferred);
    await open(joelReferred);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: outcomes.decline }));
    const dialog = await screen.findByRole("alertdialog", {
      name: review.recommend.dialog.decline.title,
    });
    await user.click(within(dialog).getByLabelText(review.recommend.reason));
    expect(await screen.findByRole("option", { name: /SC_LOW_SCORE/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /OVR_INCOME_VERIFIED/ })).not.toBeInTheDocument();
  });
});

describe("Earlier rounds on the page", () => {
  const rounds = messages.applications.nextStep.rounds;

  it("shows the officer the returned round and the reason for return above the form", async () => {
    installCase(joelReturned);
    await open(joelReturned);
    const round1 = screen.getByTestId("round-1");
    expect(round1).toHaveTextContent("Round 1 · Counter-offer");
    expect(round1).toHaveTextContent("₱120,000");
    expect(round1).toHaveTextContent("Returned by Rina Aquino");
    expect(round1).toHaveTextContent(`${rounds.reasonForReturn}: Check the employer`);
    expect(screen.getByRole("button", { name: outcomes.counter_offer })).toBeInTheDocument();
  });

  it("shows the approver round 1 with its reason while deciding round 2", async () => {
    installCase(joelRound2);
    await open(joelRound2, sessions.rina);
    expect(screen.getByTestId("earlier-rounds")).toHaveTextContent("Check the employer");
    expect(screen.queryByTestId("round-2")).not.toBeInTheDocument();
    expect(screen.getByTestId("recommendation")).toHaveTextContent("₱100,000");
  });

  it("shows no earlier rounds on a first recommendation", async () => {
    installCase(joelRecommended);
    await open(joelRecommended, sessions.rina);
    expect(screen.queryByTestId("earlier-rounds")).not.toBeInTheDocument();
  });
});

describe("Approval", () => {
  it("Above the approver's limit: Approve, Decline and Return are all disabled for Ben", async () => {
    installCase(joelRecommended);
    await open(joelRecommended, sessions.ben);
    expect(screen.getByTestId("approval-above-limit")).toHaveTextContent(
      "Above your ₱100,000 limit",
    );
    expect(screen.getByRole("button", { name: approval.approve })).toBeDisabled();
    expect(screen.getByRole("button", { name: approval.decline })).toBeDisabled();
    expect(screen.getByRole("button", { name: approval.return })).toBeDisabled();
  });

  it("Rina approves within her limit from the reason modal (reason optional)", async () => {
    const { fetchMock } = installCase(joelRecommended, {
      "/approval": { ...joelRecommended, status: "approved" },
    });
    await open(joelRecommended, sessions.rina);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: approval.approve }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: approval.approve,
      }),
    );
    await waitFor(() => expect(bodyOf(fetchMock, "/approval")).toEqual({ action: "approve" }));
  });

  it("Confirm decline: a decline recommendation is confirmed or returned, not approved", async () => {
    const declineRound = {
      ...joelRecommended.recommendation!,
      outcome: "decline" as const,
      amount: null,
      tenorMonths: null,
      rate: null,
      monthlyPayment: null,
      reason: { code: "DEC_AFFORDABILITY", staff: "Repayments too high for the verified income." },
    };
    const joelDeclineRec: ApplicationDetailDto = {
      ...joelRecommended,
      recommendation: declineRound,
      recommendations: [declineRound],
    };
    const { fetchMock } = installCase(joelDeclineRec, {
      "/approval": { ...joelDeclineRec, status: "declined" },
    });
    await open(joelDeclineRec, sessions.rina);
    const actions = screen.getByTestId("step-actions");
    expect(
      within(actions).queryByRole("button", { name: approval.approve }),
    ).not.toBeInTheDocument();
    expect(
      within(actions).queryByRole("button", { name: approval.decline }),
    ).not.toBeInTheDocument();
    expect(within(actions).getByRole("button", { name: approval.return })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(within(actions).getByRole("button", { name: approval.confirmDeclineRec }));
    const dialog = await screen.findByRole("alertdialog", {
      name: approval.confirmDeclineRecTitle,
    });
    expect(dialog).toHaveTextContent("Joel Reyes's application is declined");
    expect(dialog).toHaveTextContent("DEC_AFFORDABILITY");
    await user.click(within(dialog).getByRole("button", { name: approval.confirmDeclineRec }));
    // Confirming is the approval of the decline recommendation; the API declines the case.
    await waitFor(() => expect(bodyOf(fetchMock, "/approval")).toEqual({ action: "approve" }));
  });

  it("opens a reason modal for Return; the reason is required", async () => {
    const { fetchMock } = installCase(joelRecommended, {
      "/approval": { ...joelReturned },
    });
    await open(joelRecommended, sessions.rina);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: approval.return }));
    const dialog = await screen.findByRole("alertdialog", { name: approval.confirmReturn });
    await user.click(within(dialog).getByRole("button", { name: approval.return }));
    expect(within(dialog).getByText(approval.noteRequired)).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/approval")).toBeUndefined();
    await user.type(within(dialog).getByLabelText(approval.reasonRequired), "Check the employer");
    await user.click(within(dialog).getByRole("button", { name: approval.return }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/approval")).toEqual({
        action: "return",
        note: "Check the employer",
      }),
    );
  });

  it("opens a reason modal for Decline and sends the reason", async () => {
    const { fetchMock } = installCase(joelRecommended, {
      "/approval": { ...joelRecommended, status: "declined" },
    });
    await open(joelRecommended, sessions.rina);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: approval.decline }));
    const dialog = await screen.findByRole("alertdialog", { name: approval.confirmDecline });
    await user.type(
      within(dialog).getByLabelText(approval.reasonRequired),
      "Income does not support it",
    );
    await user.click(within(dialog).getByRole("button", { name: approval.decline }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, "/approval")).toEqual({
        action: "decline",
        note: "Income does not support it",
      }),
    );
  });

  it("tells the recommender a different approver must decide", async () => {
    installCase(joelRecommended);
    await open(joelRecommended, sessions.paolo);
    expect(screen.getByTestId("approval-recommender")).toHaveTextContent(approval.isRecommender);
    expect(screen.queryByRole("button", { name: approval.approve })).not.toBeInTheDocument();
  });

  it("shows the authority toast when the API refuses", async () => {
    installCase(joelRecommended, { "/approval": { status: 403, code: "authority_exceeded" } });
    await open(joelRecommended, { ...sessions.rina, authorityLimit: "5000000.00" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: approval.approve }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: approval.approve,
      }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(messages.applications.nextStep.toast.authority),
    );
  });
});

describe("Approved terms shown", () => {
  it("shows the approved counter-offer in the key facts, with the request as a hint", async () => {
    const joelApproved: ApplicationDetailDto = {
      ...joelRecommended,
      status: "approved",
      approvedTerms: { amount: "120000.00", tenorMonths: 36 },
      offer: {
        amount: "120000.00",
        tenorMonths: 36,
        rate: "1.60",
        monthlyPayment: "5253.33",
        totalRepayable: "189120.00",
        totalInterest: "69120.00",
        termsVersion: "v3.2",
      },
    };
    installCase(joelApproved);
    await open(joelApproved);
    const facts = screen.getByTestId("key-facts");
    expect(facts).toHaveTextContent("₱120,000");
    expect(facts).toHaveTextContent("Requested ₱200,000");
    expect(facts).toHaveTextContent("₱5,253.33");
    expect(facts).toHaveTextContent("1.60% a month");
    // The tenor did not change, so it carries no "Requested" hint.
    expect(facts).not.toHaveTextContent("Requested 36 months");
    // The Request panel keeps the application as submitted.
    expect(screen.getByTestId("request")).toHaveTextContent("₱200,000");
  });
});

describe("Application page presentation", () => {
  it("Step headings: the officer gets the step's title and instructions, others only the title", async () => {
    const header = messages.applications.nextStep.actionsHeader.review;
    installCase(joelReferred);
    const view = renderWithProviders(<ApplicationDetailView id={joelReferred.id} />, {
      session: sessions.paolo,
    });
    await screen.findByTestId("decision");
    let actions = screen.getByTestId("step-actions");
    expect(within(actions).getByRole("heading", { name: header.title })).toBeInTheDocument();
    expect(actions).toHaveTextContent(header.description);
    view.unmount();
    await open(joelReferred, sessions.rina);
    actions = screen.getByTestId("step-actions");
    expect(within(actions).getByRole("heading", { name: header.title })).toBeInTheDocument();
    expect(actions).not.toHaveTextContent(header.description);
  });

  it("History timeline: rows of four joined in the middle, a return line to each next row", async () => {
    // Six events in a 1,200px panel: two rows of four columns.
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
    const six = { ...joelReferred, history: [...Array(3)].flatMap(() => joelReferred.history) };
    installCase(six);
    await open(six);
    const history = screen.getByTestId("history");
    expect(within(history).getAllByRole("listitem")).toHaveLength(6);
    // 1→2, 2→3, 3→4 in the first row and 5→6 in the second; one return line from 4 to 5.
    expect(within(history).getAllByTestId("history-line")).toHaveLength(4);
    expect(within(history).getAllByTestId("history-return")).toHaveLength(1);
    width.mockRestore();
  });

  it("History timeline: in one column the cards just stack, with no lines", async () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    const six = { ...joelReferred, history: [...Array(3)].flatMap(() => joelReferred.history) };
    installCase(six);
    await open(six);
    const history = screen.getByTestId("history");
    expect(within(history).getAllByRole("listitem")).toHaveLength(6);
    expect(within(history).queryByTestId("history-line")).not.toBeInTheDocument();
    expect(within(history).queryByTestId("history-return")).not.toBeInTheDocument();
    width.mockRestore();
  });

  it("Reason codes line up: codes in one column, wording in the next", async () => {
    installCase(joelReferred);
    await open(joelReferred);
    const list = screen.getByTestId("reason-codes");
    expect(list).toHaveClass("sm:grid-cols-[max-content_minmax(0,1fr)]");
    for (const item of within(list).getAllByRole("listitem")) {
      expect(item).toHaveClass("sm:grid-cols-subgrid");
      // The chip keeps its own height when the wording wraps.
      expect(item.querySelector("code")).toHaveClass("self-start");
    }
  });
});

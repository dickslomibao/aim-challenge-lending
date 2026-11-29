// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeApplicationsApi } from "../test-api";
import { ApplicationDetailView } from "./application-detail-view";

const m = messages.applications.detail;

afterEach(() => vi.unstubAllGlobals());

const open = async (id: string) => {
  const view = renderWithProviders(<ApplicationDetailView id={id} />, {
    session: sessions.paolo,
  });
  await screen.findByTestId("decision");
  return view;
};

describe("Application page", () => {
  it("Status at a glance: the status sits right next to the title, as a large badge", async () => {
    installFakeApplicationsApi();
    await open("a-1001");
    const title = screen.getByRole("heading", { level: 1 });
    const badge = within(title.parentElement!).getByText(messages.applications.status.approved);
    expect(badge.closest("[data-status]")).toHaveAttribute("data-status", "approved");
    expect(badge.closest("[data-status]")).toHaveClass("h-7");
  });

  it("shows an approved decision with score, grade, rate and repayment", async () => {
    installFakeApplicationsApi();
    await open("a-1001");
    const facts = screen.getByTestId("key-facts");
    expect(facts).toHaveTextContent("₱150,000");
    expect(facts).toHaveTextContent("24 months");
    expect(facts).toHaveTextContent("₱8,050");
    expect(facts).toHaveTextContent("1.20% a month");
    expect(facts).toHaveTextContent("746");
    expect(facts).toHaveTextContent("Grade A");
    const decision = screen.getByTestId("decision");
    expect(decision).toHaveTextContent(m.outcome.approved);
    expect(decision).toHaveTextContent(m.noReasons);
    expect(decision).toHaveTextContent("Rule set v1");
    expect(screen.getByTestId("inputs")).toHaveTextContent("20.19%");
  });

  it("shows a referred case's reasons with staff wording, score lines and rule results", async () => {
    installFakeApplicationsApi();
    await open("a-1002");
    const reasons = screen.getByTestId("reason-codes");
    expect(reasons).toHaveTextContent("REF_GREY_ZONE");
    expect(reasons).toHaveTextContent("Score in the referral band (600 to 699).");
    expect(reasons).toHaveTextContent("REF_THIN_FILE");
    expect(screen.getByTestId("score-lines")).toHaveTextContent("610");
    const thin = screen.getByTestId("rule-REF_THIN_FILE");
    expect(thin).toHaveTextContent(m.ruleResult.failed);
    expect(thin).toHaveTextContent("7 months");
    expect(screen.getByTestId("rule-KO_AGE")).toHaveTextContent(m.ruleResult.passed);
  });

  it("says a case needs manual review when the bureau was down, with no score", async () => {
    installFakeApplicationsApi();
    await open("a-1003");
    expect(screen.getByTestId("manual-review")).toHaveTextContent(
      "Needs manual review: the credit bureau did not answer",
    );
    expect(screen.getByTestId("key-facts")).toHaveTextContent(m.notScored);
    expect(screen.queryByTestId("score-lines")).not.toBeInTheDocument();
    expect(screen.getByTestId("rule-KO_DEFAULT")).toHaveTextContent(m.ruleResult.not_evaluated);
  });

  it("shows the activity history: submitted by Paolo, then decided by the system", async () => {
    installFakeApplicationsApi();
    await open("a-1002");
    const items = within(screen.getByTestId("history")).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(m.events.submitted);
    expect(items[0]).toHaveTextContent("Paolo Tan");
    expect(items[1]).toHaveTextContent("Decided: Referred");
    expect(items[1]).toHaveTextContent(m.system);
    expect(items[1]).toHaveTextContent("REF_GREY_ZONE, REF_THIN_FILE");
  });

  it("shows the same status and decision after a reload and from the cache", async () => {
    installFakeApplicationsApi();
    const first = await open("a-1002");
    const snapshot = screen.getByTestId("decision").textContent;
    first.unmount();
    // A fresh page load fetches again and shows the same content.
    await open("a-1002");
    expect(screen.getByTestId("decision").textContent).toBe(snapshot);
  });

  it("keeps the detail behind tabs: Summary first, then Decision details and History", async () => {
    installFakeApplicationsApi();
    await open("a-1002");
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      m.tabs.summary,
      m.tabs.details,
      "History (2)",
    ]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    const details = screen.getByTestId("rule-results").closest("[role=tabpanel]");
    expect(details).toHaveAttribute("data-state", "inactive");
    await userEvent.setup().click(tabs[1]!);
    expect(details).toHaveAttribute("data-state", "active");
    expect(screen.getByTestId("rules-summary")).toHaveTextContent(
      "6 passed · 1 failed · 0 not evaluated",
    );
  });

  it("shows not found for an unknown application", async () => {
    installFakeApplicationsApi();
    renderWithProviders(<ApplicationDetailView id="nope" />, { session: sessions.paolo });
    expect(await screen.findByText(m.notFound.title)).toBeInTheDocument();
  });

  it("shows no access and loads nothing without application.view", () => {
    const { fetchMock } = installFakeApplicationsApi();
    renderWithProviders(<ApplicationDetailView id="a-1001" />, { session: sessions.leo });
    expect(screen.getByRole("status")).toHaveTextContent(messages.applications.noAccess.title);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes section titles and the request labels from the message catalog", async () => {
    installFakeApplicationsApi();
    await open("a-1001");
    for (const title of [m.decision, m.rules, m.scoreLines, m.inputs, m.request, m.history])
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
    const request = screen.getByTestId("request");
    for (const label of Object.values(m.fields)) expect(request).toHaveTextContent(label);
  });
});

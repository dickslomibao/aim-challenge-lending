// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeDecisioningApi } from "../test-api";
import { DecisioningView } from "./decisioning-view";

const m = messages.decisioning;

afterEach(() => vi.unstubAllGlobals());

async function setup() {
  installFakeDecisioningApi();
  const user = userEvent.setup();
  renderWithProviders(<DecisioningView />, { session: sessions.leo });
  await screen.findByTestId("rules");
  return user;
}

describe("Decisioning page (read-only)", () => {
  it("shows the header, one rule set version and three tabs with Policy rules first", async () => {
    await setup();
    expect(screen.getByRole("heading", { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getByText(m.description)).toBeInTheDocument();
    expect(screen.getByText("Rule set v1")).toBeInTheDocument();
    expect(screen.queryByText(/Scorecard v/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(Object.values(m.tabs));
    expect(screen.getByRole("tab", { name: m.tabs.rules })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("lists knockouts first, then referral rules, in one table with a coloured type", async () => {
    await setup();
    const rows = within(screen.getByTestId("rules")).getAllByTestId(/^rule-/);
    expect(rows.map((r) => r.dataset.testid)).toEqual([
      "rule-KO_AGE",
      "rule-KO_SANCTIONS",
      "rule-KO_DEFAULT",
      "rule-REF_DTI_ABOVE_CAP",
      "rule-REF_THIN_FILE",
      "rule-REF_AMOUNT_ABOVE_AUTO",
      "rule-REF_IDENTITY",
    ]);
    const knockout = screen.getByTestId("type-KO_AGE");
    expect(knockout).toHaveTextContent(m.ruleTypes.knockout);
    expect(knockout).toHaveClass("text-destructive");
    const referral = screen.getByTestId("type-REF_THIN_FILE");
    expect(referral).toHaveTextContent(m.ruleTypes.referral);
    expect(referral).toHaveClass("text-warning");
    expect(screen.getByTestId("rule-KO_AGE")).toHaveTextContent("21 to 65 years old");
    expect(screen.getByTestId("rule-REF_DTI_ABOVE_CAP")).toHaveTextContent("at most 40%");
    expect(screen.getByTestId("rules")).toHaveTextContent("no score is calculated");
  });

  it("shows the product limit and the outage referrals with the rules", async () => {
    await setup();
    expect(screen.getByTestId("product-limits")).toHaveTextContent("Personal loan ₱300,000");
    const unavailable = screen.getByTestId("unavailable");
    expect(unavailable).toHaveTextContent(m.rules.unavailable);
    for (const code of ["REF_BUREAU_UNAVAILABLE", "REF_KYC_UNAVAILABLE", "REF_CORE_UNAVAILABLE"])
      expect(unavailable).toHaveTextContent(code);
  });

  it("shows the scoring model, the bands and the grades on the Scoring model tab", async () => {
    const user = await setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.score }));
    const score = await screen.findByTestId("score");
    expect(score).toHaveTextContent("stands in for the AI credit model");
    expect(score).toHaveTextContent("Base: 560 points");
    expect(score).toHaveTextContent("between 450 and 820");
    expect(screen.getByTestId("factor-years-0")).toHaveTextContent("+11 per year");
    expect(screen.getByTestId("factor-bureauFile-1")).toHaveTextContent("Thin file+5");
    expect(screen.getByTestId("factor-dti-3")).toHaveTextContent("45% or more-35");
    expect(screen.getByTestId("factor-salaryInflows-0")).toHaveTextContent("+30");
    expect(screen.getByTestId("factor-missedPayment-0")).toHaveTextContent("-40");
    expect(screen.getByTestId("band-decline")).toHaveTextContent("Below 600");
    expect(screen.getByTestId("band-refer")).toHaveTextContent("600–699");
    expect(screen.getByTestId("band-autoApprove")).toHaveTextContent("700 and above");
    expect(screen.getByTestId("grade-A")).toHaveTextContent("740 and above");
    expect(screen.getByTestId("grade-B")).toHaveTextContent("700–739");
    expect(screen.getByTestId("grade-C")).toHaveTextContent("600–699");
    expect(screen.getByTestId("grade-D")).toHaveTextContent("560–599");
    expect(screen.getByTestId("grade-E")).toHaveTextContent("Below 560");
    expect(screen.queryByText(/Maria Santos|Joel Reyes/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("rules")).not.toBeInTheDocument();
  });

  it("shows each reason code with type, staff and borrower wording on its tab", async () => {
    const user = await setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.reasons }));
    const low = await screen.findByTestId("reason-SC_LOW_SCORE");
    expect(low).toHaveTextContent(m.reasonTypes.decline);
    expect(low).toHaveTextContent("Score below 600.");
    expect(low).toHaveTextContent("We are unable to approve your application at this time.");
    expect(screen.getByTestId("reason-REF_THIN_FILE")).toHaveTextContent(
      "We could not confirm enough credit history.",
    );
    expect(screen.getByTestId("reason-OVR_INCOME_VERIFIED")).toHaveTextContent(
      m.reasonTypes.override,
    );
    expect(screen.getByTestId("reason-CO_AFFORDABILITY")).toHaveTextContent(
      m.reasonTypes.counterOffer,
    );
    expect(screen.queryByTestId("reason-KO_KYC")).not.toBeInTheDocument();
  });

  it("loads the configuration from the API", async () => {
    const { fetchMock } = installFakeDecisioningApi();
    renderWithProviders(<DecisioningView />, { session: sessions.leo });
    await screen.findByTestId("rules");
    expect(fetchMock).toHaveBeenCalledWith("/api/decisioning/config", expect.anything());
  });

  it("shows no access and loads nothing without decisioning.view", () => {
    const { fetchMock } = installFakeDecisioningApi();
    renderWithProviders(<DecisioningView />, { session: sessions.paolo });
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("offers a retry when the configuration cannot be loaded", async () => {
    installFakeDecisioningApi({ failing: true });
    renderWithProviders(<DecisioningView />, { session: sessions.leo });
    expect(await screen.findByText(m.loadError.title)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: m.loadError.retry })).toBeInTheDocument();
  });

  it("is read-only and says the configuration is seeded", async () => {
    await setup();
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.getByRole("note")).toHaveTextContent(m.readOnlyNote);
  });

  it("takes tab and section headings from the message catalog", async () => {
    const user = await setup();
    expect(screen.getByRole("heading", { level: 2, name: m.rules.title })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: m.tabs.score }));
    for (const title of [m.score.title, m.bands.title, m.grades.title])
      expect(await screen.findByRole("heading", { level: 2, name: title })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: m.tabs.reasons }));
    expect(
      await screen.findByRole("heading", { level: 2, name: m.reasonCodes.title }),
    ).toBeInTheDocument();
  });
});

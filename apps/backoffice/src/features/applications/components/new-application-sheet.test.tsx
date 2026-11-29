// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeApplicationsApi } from "../test-api";
import { NewApplicationSheet } from "./new-application-sheet";

const router = vi.hoisted(() => ({ push: vi.fn() }));
const onOpenChange = vi.hoisted(() => vi.fn());
const NewApplicationView = () => <NewApplicationSheet open onOpenChange={onOpenChange} />;
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const m = messages.applications.form;

beforeEach(() => {
  router.push.mockClear();
  onOpenChange.mockClear();
  toast.error.mockClear();
  toast.success.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

async function fillMaria(user: ReturnType<typeof userEvent.setup>, amount = "150000") {
  await user.click(await screen.findByRole("combobox", { name: m.applicant }));
  await user.click(await screen.findByRole("option", { name: "Maria Santos" }));
  await user.type(screen.getByLabelText(m.amount), amount);
  await user.type(screen.getByLabelText(m.tenor), "24");
  await user.type(screen.getByLabelText(m.purpose), "Home improvement");
  await user.type(screen.getByLabelText(m.income), "78000");
  for (const label of [m.consents.creditCheck, m.consents.dataProcessing])
    await user.click(screen.getByLabelText(label));
  await user.click(screen.getByLabelText(m.consents.terms.replace("{version}", "v3.2")));
}

describe("New application", () => {
  it("Letters never reach an amount: ₱ shown, letters dropped, sent as a decimal string", async () => {
    const { fetchMock } = installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    await fillMaria(user, "15a0b000");
    const amount = screen.getByLabelText(m.amount);
    expect(amount).toHaveValue("150,000");
    expect(amount.closest("[data-slot=input-group]")).toHaveTextContent("₱");
    await user.click(screen.getByRole("button", { name: m.submit }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: m.confirm.action }));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ amount: "150000" });
  });

  it("Tenor takes digits only", async () => {
    installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    const tenor = await screen.findByLabelText(m.tenor);
    await user.type(tenor, "2x4");
    expect(tenor).toHaveValue("24");
  });

  it("submits after confirmation, closes the sheet and confirms the decided case", async () => {
    const { fetchMock } = installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    await fillMaria(user);
    expect(screen.getByText("Born 1990-05-12 · Ayala Land Inc.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: m.submit }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Maria Santos, ₱150,000 over 24 months");
    expect(fetchMock).not.toHaveBeenCalledWith("/api/applications", expect.anything());
    await user.click(within(dialog).getByRole("button", { name: m.confirm.action }));

    // To the list: the sheet closes, a toast names the case and its decision.
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalledWith("APP-1001 submitted: Approved");
    expect(router.push).toHaveBeenCalledWith("/applications");
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      applicantId: "50000000-0000-4000-8000-000000000001",
      productCode: "PL",
      amount: "150000",
      tenorMonths: 24,
      purpose: "Home improvement",
      monthlyIncome: "78000",
      consents: { creditCheck: true, dataProcessing: true, terms: true },
      submitKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it("shows the product's range on the amount field and sends nothing", async () => {
    const { fetchMock } = installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    await fillMaria(user, "600000");
    await user.click(screen.getByRole("button", { name: m.submit }));
    expect(
      await screen.findByText("Enter an amount from ₱20,000 to ₱500,000."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("names every missing field and consent before sending", async () => {
    installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    await user.click(await screen.findByRole("button", { name: m.submit }));
    expect((await screen.findAllByText(m.errors.required)).length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByText(m.errors.consentRequired)).toHaveLength(3);
  });

  it("shows the API's field errors on the fields", async () => {
    installFakeApplicationsApi({
      postResult: () =>
        new Response(
          JSON.stringify({
            status: 400,
            code: "validation",
            errors: [{ field: "monthlyIncome", code: "income_not_positive" }],
          }),
          { status: 400, headers: { "content-type": "application/problem+json" } },
        ),
    });
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    await fillMaria(user);
    await user.click(screen.getByRole("button", { name: m.submit }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: m.confirm.action,
      }),
    );
    expect(await screen.findByText(m.errors.incomeNotPositive)).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens as a side sheet titled New application, and Cancel closes it", async () => {
    installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(<NewApplicationView />, { session: sessions.paolo });
    const sheet = await screen.findByRole("dialog", { name: m.title });
    await within(sheet).findByRole("combobox", { name: m.applicant });
    await user.click(within(sheet).getByRole("button", { name: m.cancel }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows no access to a user who cannot create applications", () => {
    const { fetchMock } = installFakeApplicationsApi();
    renderWithProviders(<NewApplicationView />, { session: sessions.leo });
    expect(screen.getByRole("status")).toHaveTextContent(
      messages.applications.noCreateAccess.title,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

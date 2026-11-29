// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeSimulatorsApi } from "../test-api";
import { SimulatedServicesView } from "./simulated-services-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const m = messages.simulatedServices;

async function setup() {
  const api = installFakeSimulatorsApi();
  const user = userEvent.setup();
  renderWithProviders(<SimulatedServicesView />, { session: sessions.leo });
  await screen.findByTestId("service-bureau");
  return { user, api };
}

beforeEach(() => Object.values(toast).forEach((fn) => fn.mockClear()));
afterEach(() => vi.unstubAllGlobals());

describe("Simulated services page", () => {
  it("marks the services as simulated and shows each with its mode and seeded responses", async () => {
    await setup();
    expect(screen.getByRole("heading", { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(m.banner);
    for (const key of [
      "bureau",
      "kycAml",
      "coreCustomer",
      "coreCatalogue",
      "eSignature",
      "coreBooking",
    ] as const) {
      const card = screen.getByTestId(`service-${key}`);
      expect(within(card).getByRole("heading", { name: m.services[key].name })).toBeInTheDocument();
      expect(within(card).getByTestId(`mode-${key}`)).toHaveTextContent(m.modes.ok);
    }
    const bureau = screen.getByTestId("service-bureau");
    expect(bureau).toHaveTextContent("Interface CreditBureau");
    expect(bureau).toHaveTextContent("Thin file: 1 credit card, 7 months of history");
    expect(screen.getByTestId("service-coreCustomer")).toHaveTextContent(
      "Customer since 2020 · salary of ₱78,000 credited monthly",
    );
    expect(screen.getByTestId("service-coreBooking")).toHaveTextContent(
      "Interface CoreLoanBooking",
    );
    expect(screen.getByTestId("service-kycAml")).toHaveTextContent(
      "Rosa VillanuevaIdentity verified · sanctions list hit",
    );
  });

  it("switches the bureau to outage through the API and explains the manual-review fallback", async () => {
    const { user, api } = await setup();
    const bureau = within(screen.getByTestId("service-bureau"));
    await user.click(bureau.getByRole("radio", { name: m.modes.outage }));
    expect(api.calls).toContainEqual({
      method: "PATCH",
      path: "/simulated-services/bureau",
      body: { mode: "outage" },
    });
    await waitFor(() =>
      expect(bureau.getByTestId("mode-bureau")).toHaveTextContent(m.modes.outage),
    );
    expect(bureau.getByTestId("failure-bureau")).toHaveTextContent(m.failure.bureau);
    expect(toast.success).toHaveBeenCalledWith("Credit bureau switched to Outage.");
  });

  it("After-approval services: switching either to outage explains the retry", async () => {
    const { user } = await setup();
    for (const key of ["eSignature", "coreBooking"] as const) {
      const card = within(screen.getByTestId(`service-${key}`));
      await user.click(card.getByRole("radio", { name: m.modes.outage }));
      await waitFor(() =>
        expect(card.getByTestId(`failure-${key}`)).toHaveTextContent(m.failure[key]),
      );
    }
  });

  it("switches KYC and AML to timeout and back to working", async () => {
    const { user } = await setup();
    const kyc = within(screen.getByTestId("service-kycAml"));
    await user.click(kyc.getByRole("radio", { name: m.modes.timeout }));
    await waitFor(() => expect(kyc.getByTestId("mode-kycAml")).toHaveTextContent(m.modes.timeout));
    expect(kyc.getByTestId("failure-kycAml")).toHaveTextContent(m.failure.kycAml);
    await user.click(kyc.getByRole("radio", { name: m.modes.ok }));
    await waitFor(() => expect(kyc.getByTestId("mode-kycAml")).toHaveTextContent(m.modes.ok));
    expect(kyc.queryByTestId("failure-kycAml")).not.toBeInTheDocument();
  });

  it("explains a refused switch and keeps the mode", async () => {
    const { user, api } = await setup();
    api.failNextPatch();
    const bureau = within(screen.getByTestId("service-bureau"));
    await user.click(bureau.getByRole("radio", { name: m.modes.outage }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(m.toast.forbidden));
    expect(bureau.getByTestId("mode-bureau")).toHaveTextContent(m.modes.ok);
  });

  it("shows no access and loads nothing without simulators.manage", () => {
    const { fetchMock } = installFakeSimulatorsApi();
    renderWithProviders(<SimulatedServicesView />, { session: sessions.paolo });
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

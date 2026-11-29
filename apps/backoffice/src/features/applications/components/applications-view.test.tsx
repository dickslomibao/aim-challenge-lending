// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeApplicationsApi } from "../test-api";
import { navigation } from "@/test/navigation";
import { ApplicationsView } from "./applications-view";
import { NewApplicationProvider } from "./new-application-provider";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));
const router = navigation;

const m = messages.applications;

beforeEach(() => navigation.reset("/applications"));
afterEach(() => vi.unstubAllGlobals());

describe("Applications list", () => {
  it("lists applications newest first with a coloured status badge", async () => {
    installFakeApplicationsApi();
    renderWithProviders(<ApplicationsView />, { session: sessions.paolo });
    await screen.findByTestId("application-row-APP-1001");
    const rows = screen.getAllByTestId(/^application-row-/).map((r) => r.dataset.testid);
    expect(rows).toEqual([
      "application-row-APP-1003",
      "application-row-APP-1002",
      "application-row-APP-1001",
    ]);
    const maria = screen.getByTestId("application-row-APP-1001");
    expect(maria).toHaveTextContent("Maria Santos");
    expect(maria).toHaveTextContent("Personal loan");
    expect(maria).toHaveTextContent("₱150,000");
    expect(maria).toHaveTextContent("24 months");
    expect(within(maria).getByText(m.status.approved)).toHaveAttribute("data-status", "approved");
    expect(
      within(screen.getByTestId("application-row-APP-1002")).getByText(m.status.referred),
    ).toHaveAttribute("data-status", "referred");
  });

  it("opens the application when its row is clicked", async () => {
    installFakeApplicationsApi();
    renderWithProviders(<ApplicationsView />, { session: sessions.paolo });
    await userEvent.setup().click(await screen.findByTestId("application-row-APP-1002"));
    expect(router.push).toHaveBeenCalledWith("/applications/a-1002");
  });

  it("offers New application to a loan officer, opening a side sheet over the list", async () => {
    installFakeApplicationsApi();
    const user = userEvent.setup();
    renderWithProviders(
      <NewApplicationProvider>
        <ApplicationsView />
      </NewApplicationProvider>,
      { session: sessions.paolo },
    );
    await user.click(await screen.findByRole("button", { name: m.new }));
    expect(await screen.findByRole("dialog", { name: m.form.title })).toBeInTheDocument();
    expect(screen.getByTestId("application-row-APP-1001")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens the sheet for an old /applications/new link and drops ?new=1", async () => {
    installFakeApplicationsApi();
    renderWithProviders(
      <NewApplicationProvider>
        <ApplicationsView openNew />
      </NewApplicationProvider>,
      { session: sessions.paolo },
    );
    expect(await screen.findByRole("dialog", { name: m.form.title })).toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith("/applications");
  });

  it("shows no New application button without the shared sheet (no application.create)", async () => {
    installFakeApplicationsApi();
    renderWithProviders(
      <NewApplicationProvider>
        <ApplicationsView />
      </NewApplicationProvider>,
      { session: sessions.marco },
    );
    await screen.findByTestId("application-row-APP-1001");
    expect(screen.queryByRole("button", { name: m.new })).not.toBeInTheDocument();
  });

  it("takes the title and column names from the message catalog", async () => {
    installFakeApplicationsApi();
    renderWithProviders(<ApplicationsView />, { session: sessions.paolo });
    await screen.findByTestId("application-row-APP-1001");
    expect(screen.getByRole("heading", { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(
      Object.values(m.columns),
    );
  });

  it("shows no access and loads nothing without application.view", () => {
    const { fetchMock } = installFakeApplicationsApi();
    renderWithProviders(<ApplicationsView />, { session: sessions.leo });
    expect(screen.getByRole("status")).toHaveTextContent(m.noAccess.title);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: m.new })).not.toBeInTheDocument();
  });

  it("offers a retry when applications cannot be loaded", async () => {
    installFakeApplicationsApi({ failing: true });
    renderWithProviders(<ApplicationsView />, { session: sessions.paolo });
    expect(await screen.findByText(m.loadError.title)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: m.loadError.retry })).toBeInTheDocument();
  });
});

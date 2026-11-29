// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SidebarProvider } from "@whitebank/ui/components/sidebar";
import messages from "../../messages/en.json";
import type { Session } from "@/lib/session/types";
import { renderWithProviders, sessions } from "../test/render";
import { NavMain } from "./nav-main";

vi.mock("next/navigation", () => ({ usePathname: () => "/closing/booking" }));

function installCounts(body: Record<string, number>) {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

const renderNav = (session: Session = sessions.lara) =>
  renderWithProviders(
    <SidebarProvider>
      <NavMain />
    </SidebarProvider>,
    { session },
  );

afterEach(() => vi.unstubAllGlobals());

describe("Sidebar badges: next-step counts", () => {
  it("shows the checker's counts on Booking and Booking exceptions, and the section total", async () => {
    installCounts({ applications: 0, booking: 2, bookingExceptions: 1 });
    renderNav();
    const booking = await screen.findByRole("link", { name: /^Booking2 cases wait for you/ });
    expect(within(booking).getByTestId("next-step-count")).toHaveTextContent("2");
    expect(
      screen.getByRole("link", { name: /Booking exceptions1 case waits for you/ }),
    ).toBeInTheDocument();
    const section = screen.getByRole("button", { name: /Closing and booking/ });
    expect(within(section).getByTestId("next-step-count")).toHaveTextContent("3");
    // Nothing waits in My work, so no badge there.
    const myWork = screen.getByRole("button", { name: messages.nav.sections.myWork });
    expect(within(myWork).queryByTestId("next-step-count")).not.toBeInTheDocument();
  });

  it("shows Rina's approvals and Paolo's work queue as the My work total", async () => {
    installCounts({
      applications: 0,
      booking: 0,
      bookingExceptions: 0,
      workQueues: 0,
      approvals: 1,
    });
    const view = renderNav(sessions.rina);
    // My work is collapsed here (the page is under Closing and booking): its total shows.
    const myWork = screen.getByRole("button", { name: /^My work/ });
    expect(await within(myWork).findByTestId("next-step-count")).toHaveTextContent("1");
    view.unmount();
    vi.unstubAllGlobals();
    installCounts({
      applications: 1,
      booking: 0,
      bookingExceptions: 0,
      workQueues: 2,
      approvals: 0,
    });
    renderNav(sessions.paolo);
    const paoloWork = screen.getByRole("button", { name: /^My work/ });
    expect(await within(paoloWork).findByTestId("next-step-count")).toHaveTextContent("3");
  });

  it("does not ask (or poll) for a reader who acts on no step", () => {
    const { fetchMock } = installCounts({ applications: 0, booking: 0, bookingExceptions: 0 });
    renderNav({ ...sessions.lara, permissions: ["application.view", "referral.review"] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks only when the user can see applications", () => {
    const { fetchMock } = installCounts({ applications: 0, booking: 0, bookingExceptions: 0 });
    renderNav(sessions.leo);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("next-step-count")).not.toBeInTheDocument();
  });
});

describe("Sidebar links by permission", () => {
  it("Loan officer: Paolo has no Oversight group and only Products under Configuration", async () => {
    installCounts({});
    renderNav(sessions.paolo);
    expect(screen.getByText(messages.nav.groups.operations)).toBeInTheDocument();
    expect(screen.queryByText(messages.nav.groups.oversight)).not.toBeInTheDocument();
    expect(screen.getByText(messages.nav.groups.administration)).toBeInTheDocument();
    expect(screen.queryByText(messages.nav.items.usersRoles)).not.toBeInTheDocument();
  });

  it("Tenant admin: Leo has no Operations group and Configuration without the removed screens", async () => {
    installCounts({});
    renderNav(sessions.leo);
    expect(screen.getByRole("link", { name: messages.nav.items.dashboard })).toBeInTheDocument();
    expect(screen.queryByText(messages.nav.groups.operations)).not.toBeInTheDocument();
    expect(screen.getByText(messages.nav.groups.oversight)).toBeInTheDocument();
    expect(screen.queryByText(/Approval matrix|Tenant settings/)).not.toBeInTheDocument();
    // Configuration links: opening the section lists exactly the four built screens.
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: messages.nav.sections.configuration }));
    const items = messages.nav.items;
    for (const label of [
      items.products,
      items.decisioning,
      items.usersRoles,
      items.simulatedServices,
    ])
      expect(await screen.findByRole("link", { name: label })).toBeInTheDocument();
    expect(screen.queryByText(/Approval matrix|Tenant settings/)).not.toBeInTheDocument();
  });
});

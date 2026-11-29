// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SidebarProvider } from "@whitebank/ui/components/sidebar";
import messages from "../../messages/en.json";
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

const renderNav = (session = sessions.lara) =>
  renderWithProviders(
    <SidebarProvider>
      <NavMain />
    </SidebarProvider>,
    { session },
  );

afterEach(() => vi.unstubAllGlobals());

describe("Sidebar next-step counts", () => {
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

  it("does not ask (or poll) for a reader who acts on no step, such as an approver today", () => {
    const { fetchMock } = installCounts({ applications: 0, booking: 0, bookingExceptions: 0 });
    renderNav({ ...sessions.lara, permissions: ["application.view", "application.approve"] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks only when the user can see applications", () => {
    const { fetchMock } = installCounts({ applications: 0, booking: 0, bookingExceptions: 0 });
    renderNav(sessions.leo);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("next-step-count")).not.toBeInTheDocument();
  });
});

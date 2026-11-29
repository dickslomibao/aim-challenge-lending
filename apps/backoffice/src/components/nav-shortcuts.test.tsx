// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NewApplicationProvider } from "@/features/applications/components/new-application-provider";
import { installFakeApplicationsApi } from "@/features/applications/test-api";
import { SidebarProvider } from "@whitebank/ui/components/sidebar";
import messages from "../../messages/en.json";
import type { Session } from "@/lib/session/types";
import { renderWithProviders, sessions } from "../test/render";
import { NavShortcuts } from "./nav-shortcuts";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/configuration/products",
  useRouter: () => router,
}));

const renderShortcuts = (session: Session = sessions.paolo) =>
  renderWithProviders(
    <NewApplicationProvider>
      <SidebarProvider>
        <NavShortcuts />
      </SidebarProvider>
    </NewApplicationProvider>,
    { session },
  );

afterEach(() => vi.unstubAllGlobals());

describe("Sidebar shortcuts", () => {
  it("opens the New application sheet on the current page, without navigating", async () => {
    installFakeApplicationsApi();
    const user = userEvent.setup();
    renderShortcuts();
    await user.click(screen.getByRole("button", { name: messages.nav.shortcuts.newApplication }));
    expect(
      await screen.findByRole("dialog", { name: messages.applications.form.title }),
    ).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("hides New application from users who cannot create applications", () => {
    renderShortcuts(sessions.rina);
    expect(
      screen.queryByRole("button", { name: messages.nav.shortcuts.newApplication }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.nav.shortcuts.myQueue })).toBeInTheDocument();
  });

  it("No shortcuts: the group is not shown to Leo", () => {
    renderShortcuts(sessions.leo);
    expect(screen.queryByText(messages.nav.groups.shortcuts)).not.toBeInTheDocument();
  });
});

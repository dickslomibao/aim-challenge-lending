// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SidebarProvider } from "@whitebank/ui/components/sidebar";
import messages from "../../messages/en.json";
import { renderWithProviders, sessions } from "../test/render";
import { NavUser } from "./nav-user";

const signOut = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/session/actions", () => ({ signOut }));

function renderMenu(session = sessions.leo) {
  return renderWithProviders(
    <SidebarProvider>
      <NavUser />
    </SidebarProvider>,
    { session },
  );
}

describe("NavUser", () => {
  it("shows the signed-in user and their role", () => {
    renderMenu();
    expect(screen.getAllByText("Leo Santiago").length).toBeGreaterThan(0);
    expect(screen.getByText(messages.usersRoles.roles.tenantAdmin.name)).toBeInTheDocument();
  });

  it("shows another user's name and role", () => {
    renderMenu(sessions.paolo);
    expect(screen.getAllByText("Paolo Tan").length).toBeGreaterThan(0);
    expect(screen.getByText(messages.usersRoles.roles.loanOfficer.name)).toBeInTheDocument();
  });

  it("signs out from the user menu", async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole("button", { name: /Leo Santiago/ }));
    await user.click(await screen.findByRole("menuitem", { name: messages.user.signOut }));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
  });
});

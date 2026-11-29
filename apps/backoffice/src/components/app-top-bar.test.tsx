// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SidebarProvider } from "@whitebank/ui/components/sidebar";
import messages from "../../messages/en.json";
import { renderWithProviders } from "../test/render";
import { AppTopBar } from "./app-top-bar";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

const renderAt = (pathname: string) => {
  path.current = pathname;
  renderWithProviders(
    <SidebarProvider>
      <AppTopBar />
    </SidebarProvider>,
  );
  return screen.getByRole("navigation", { name: messages.shell.breadcrumb.label });
};

describe("Shell top bar", () => {
  it("Top bar: has the sidebar toggle and the theme menu (spec backoffice-theme)", () => {
    renderAt("/");
    expect(screen.getByRole("button", { name: messages.shell.toggleSidebar })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.theme.label })).toBeInTheDocument();
  });

  it("Breadcrumb on a menu page: Configuration › Users and roles", () => {
    const crumb = renderAt("/configuration/users-roles");
    expect(crumb).toHaveTextContent(
      `${messages.nav.sections.configuration}${messages.nav.items.usersRoles}`,
    );
    // The current page is not a link (shadcn marks it role="link" aria-disabled, without href).
    expect(crumb.querySelector("a[href]")).toBeNull();
  });

  it("Breadcrumb on a case: My work › Applications (a link back) › Details", () => {
    const crumb = renderAt("/applications/3e5c8527");
    expect(
      within(crumb).getByRole("link", { name: messages.nav.items.applications }),
    ).toHaveAttribute("href", "/applications");
    expect(crumb).toHaveTextContent(messages.shell.breadcrumb.details);
  });

  it("Breadcrumb on the Dashboard", () => {
    expect(renderAt("/")).toHaveTextContent(messages.nav.items.dashboard);
  });
});

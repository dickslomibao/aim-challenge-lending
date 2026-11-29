// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { mockPermissions, mockRoles, mockUsers } from "../mock-data";
import { installFakeApi } from "../test-api";
import { navigation } from "@/test/navigation";
import { UsersRolesView } from "./users-roles-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const m = messages.usersRoles;
let api: ReturnType<typeof installFakeApi>;

async function setup(session = sessions.leo) {
  const user = userEvent.setup();
  renderWithProviders(<UsersRolesView />, { session });
  if (session.permissions.includes("users.view")) await screen.findByTestId("user-row-u-rina");
  return user;
}

const rows = () => screen.getAllByTestId(/^user-row-/);

beforeEach(() => {
  navigation.reset("/configuration/users-roles");
  api = installFakeApi();
  Object.values(toast).forEach((fn) => fn.mockClear());
});
afterEach(() => vi.unstubAllGlobals());

describe("Users and roles page", () => {
  it("shows the header, Invite user and the Users tab first for a manager", async () => {
    await setup();
    expect(screen.getByRole("heading", { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getByText(m.description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: m.invite })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: new RegExp(m.tabs.users) })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(rows()).toHaveLength(mockUsers.length);
  });

  it("switches to the roles view on the same page", async () => {
    const user = await setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.roles }));
    expect(await screen.findByTestId("role-card-approver")).toBeVisible();
    expect(screen.queryByTestId("user-row-u-rina")).not.toBeInTheDocument();
  });

  it("hides Invite user and row actions for a read-only viewer", async () => {
    await setup(sessions.viewer);
    expect(screen.queryByRole("button", { name: m.invite })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Open actions for/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ben Ocampo" })).not.toBeInTheDocument();
    expect(screen.getByText("Ben Ocampo")).toBeInTheDocument();
  });

  it("shows no access, and loads nothing, without users.view", async () => {
    await setup(sessions.paolo);
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(screen.queryByTestId(/^user-row-/)).not.toBeInTheDocument();
    expect(api.fetchMock).not.toHaveBeenCalled();
  });
});

describe("Users list", () => {
  it("shows the approval limit only for approvers", async () => {
    await setup();
    expect(
      within(screen.getByTestId("user-row-u-rina")).getAllByText("₱1,000,000").length,
    ).toBeGreaterThan(0);
    const paolo = within(screen.getByTestId("user-row-u-paolo"));
    expect(paolo.getByText(messages.common.noLimit)).toHaveClass("sr-only");
    expect(paolo.queryByText(/₱/)).not.toBeInTheDocument();
  });

  it("searches by name or email", async () => {
    const user = await setup();
    await user.type(screen.getByRole("searchbox", { name: messages.table.search }), "rina");
    // The search is sent once typing stops, and kept in the URL.
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(navigation.query()).toBe("q=rina");
  });

  it("filters by role", async () => {
    const user = await setup();
    await user.click(screen.getByRole("combobox", { name: m.users.columns.role }));
    await user.click(await screen.findByRole("option", { name: m.roles.approver.name }));
    expect(rows().map((row) => row.dataset.testid)).toEqual(["user-row-u-ben", "user-row-u-rina"]);
  });

  it("shows an empty state and clears the filters", async () => {
    const user = await setup();
    await user.type(screen.getByRole("searchbox", { name: messages.table.search }), "nobody-here");
    expect(await screen.findByText(m.users.empty.title)).toBeInTheDocument();
    // The toolbar and the empty state both offer Clear filters; either clears.
    await user.click(screen.getAllByRole("button", { name: m.users.empty.clear })[0]!);
    await waitFor(() => expect(rows()).toHaveLength(mockUsers.length));
  });
});

describe("User form", () => {
  it("opens Ben Ocampo with his details filled in", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "Ben Ocampo" }));
    const panel = await screen.findByRole("dialog", { name: m.form.editTitle });
    expect(within(panel).getByLabelText(m.form.name)).toHaveValue("Ben Ocampo");
    expect(within(panel).getByLabelText(m.form.approvalLimit)).toHaveValue("100,000.00");
  });

  it("Letters never reach the approval limit: ₱ shown, saved as a decimal string", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "Ben Ocampo" }));
    const panel = await screen.findByRole("dialog");
    const limit = within(panel).getByLabelText(m.form.approvalLimit);
    expect(limit.closest("[data-slot=input-group]")).toHaveTextContent("₱");
    await user.clear(limit);
    await user.type(limit, "15o,000x");
    expect(limit).toHaveValue("15,000");
    await user.click(within(panel).getByRole("button", { name: m.form.submitEdit }));
    await waitFor(() =>
      expect(api.calls).toContainEqual(
        expect.objectContaining({ body: expect.objectContaining({ approvalLimit: "15000" }) }),
      ),
    );
  });

  it("validates on the client before calling the API", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: m.invite }));
    const panel = await screen.findByRole("dialog", { name: m.form.inviteTitle });
    expect(within(panel).queryByLabelText(m.form.approvalLimit)).not.toBeInTheDocument();
    await user.type(within(panel).getByLabelText(m.form.email), "not-an-email");
    await user.click(within(panel).getByRole("button", { name: m.form.submitInvite }));
    expect(await within(panel).findByText(m.form.errors.nameRequired)).toBeInTheDocument();
    expect(within(panel).getByText(m.form.errors.emailInvalid)).toBeInTheDocument();
    expect(api.calls.filter((c) => c.method !== "GET")).toHaveLength(0);
  });

  it("saves: success message, panel closes, list shows the new limit", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "Ben Ocampo" }));
    const panel = await screen.findByRole("dialog");
    const limit = within(panel).getByLabelText(m.form.approvalLimit);
    await user.clear(limit);
    await user.type(limit, "150000");
    await user.click(within(panel).getByRole("button", { name: m.form.submitEdit }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Saved changes to Ben Ocampo.");
    expect(api.calls).toContainEqual(
      expect.objectContaining({
        method: "PATCH",
        path: "/users/u-ben",
        body: expect.objectContaining({ approvalLimit: "150000" }),
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByTestId("user-row-u-ben")).getAllByText("₱150,000").length,
      ).toBeGreaterThan(0),
    );
  });

  it("keeps an approver's exact limit when only the name changes", async () => {
    api.users.find((u) => u.id === "u-ben")!.approvalLimit = "100000.50";
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "Ben Ocampo" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByLabelText(m.form.approvalLimit)).toHaveValue("100,000.50");
    const name = within(panel).getByLabelText(m.form.name);
    await user.clear(name);
    await user.type(name, "Ben O. Ocampo");
    await user.click(within(panel).getByRole("button", { name: m.form.submitEdit }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const patch = api.calls.find((c) => c.method === "PATCH");
    expect(patch?.body).toMatchObject({ name: "Ben O. Ocampo", approvalLimit: "100000.50" });
  });

  it("shows a rejected save on the field and leaves the list unchanged", async () => {
    const user = await setup();
    api.failNext({ status: 409, code: "email_taken" });
    await user.click(screen.getByRole("button", { name: "Ben Ocampo" }));
    const panel = await screen.findByRole("dialog");
    const email = within(panel).getByLabelText(m.form.email);
    await user.clear(email);
    await user.type(email, "rina.aquino@whitebank.test");
    await user.click(within(panel).getByRole("button", { name: m.form.submitEdit }));

    expect(await within(panel).findByText(m.form.errors.emailTaken)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(
      within(screen.getByTestId("user-row-u-ben")).getByText("ben.ocampo@whitebank.test"),
    ).toBeInTheDocument();
  });

  it("explains a rule conflict when deactivating", async () => {
    const user = await setup();
    api.failNext({ status: 409, code: "self_deactivation" });
    await user.click(screen.getByRole("button", { name: "Open actions for Leo Santiago" }));
    await user.click(await screen.findByRole("menuitem", { name: m.users.rowActions.deactivate }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(m.toast.self_deactivation));
  });
});

describe("Roles and permissions", () => {
  it("shows approver limits and user count", async () => {
    const user = await setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.roles }));
    const card = await screen.findByTestId("role-card-approver");
    expect(within(card).getByText("₱100,000")).toBeInTheDocument();
    expect(within(card).getByText("₱1,000,000")).toBeInTheDocument();
    expect(within(card).getByText("2 users")).toBeInTheDocument();
  });

  it("shows each role's permissions with a View or Manage level", async () => {
    const user = await setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.roles }));
    const admin = within(await screen.findByTestId("role-card-tenantAdmin"));
    const viewUsers = admin.getByText(m.permissions.users_view.title).closest("li") as HTMLElement;
    const manageUsers = admin
      .getByText(m.permissions.users_manage.title)
      .closest("li") as HTMLElement;
    await waitFor(() =>
      expect(within(viewUsers).getByText(m.permissionLevels.view)).toBeInTheDocument(),
    );
    expect(within(manageUsers).getByText(m.permissionLevels.manage)).toBeInTheDocument();
  });

  it("lists the read-only catalog with title, level and key, without role columns", async () => {
    const user = await setup();
    await user.click(screen.getByRole("tab", { name: m.tabs.permissions }));
    expect(await screen.findAllByTestId(/^permission-row-/)).toHaveLength(mockPermissions.length);
    const usersView = within(screen.getByTestId("permission-row-users.view"));
    expect(usersView.getByText(m.permissions.users_view.title)).toBeInTheDocument();
    expect(usersView.getByText(m.permissionLevels.view)).toBeInTheDocument();
    expect(usersView.getByText("users.view")).toBeInTheDocument();
    const panel = within(screen.getByRole("tabpanel"));
    expect(
      panel.queryByRole("columnheader", { name: m.roles.tenantAdmin.name }),
    ).not.toBeInTheDocument();
    expect(panel.queryByRole("button")).not.toBeInTheDocument();
  });

  it("hides the Roles and Permissions tabs without their view permissions", async () => {
    await setup({ ...sessions.viewer, permissions: ["users.view"] });
    expect(screen.queryByRole("tab", { name: m.tabs.roles })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: m.tabs.permissions })).not.toBeInTheDocument();
    expect(mockRoles.length).toBeGreaterThan(0);
  });
});

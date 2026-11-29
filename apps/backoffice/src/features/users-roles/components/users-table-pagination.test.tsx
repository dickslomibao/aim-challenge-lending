// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { useListParams } from "@/lib/table/use-list-params";
import { navigation } from "@/test/navigation";
import { renderWithProviders } from "../../../test/render";
import { userFilterKeys } from "../api";
import { mockUsers } from "../mock-data";
import { UsersTable } from "./users-table";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const t = messages.table;
const u = messages.usersRoles;
const many = Array.from({ length: 23 }, (_, i) => ({
  ...mockUsers[0]!,
  id: `u-${i + 1}`,
  name: `Staff ${i + 1}`,
  email: `staff${i + 1}@whitebank.test`,
}));

/** The table with its view in the URL; the rows stand in for the server's page. */
function Harness() {
  const params = useListParams(userFilterKeys);
  const { page, pageSize } = params.view;
  return (
    <UsersTable
      users={many.slice((page - 1) * pageSize, page * pageSize)}
      total={many.length}
      params={params}
      onEdit={vi.fn()}
      onToggleStatus={vi.fn()}
      canManage={false}
    />
  );
}

beforeEach(() => navigation.reset("/configuration/users-roles"));

describe("Users: pagination and status filter in the URL", () => {
  it("pages the users 10 at a time, the page in the URL", async () => {
    renderWithProviders(<Harness />);
    expect(screen.getByText("Staff 1")).toBeInTheDocument();
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 3");
    await userEvent.setup().click(screen.getByRole("button", { name: t.next }));
    await waitFor(() => expect(screen.getByText("Staff 11")).toBeInTheDocument());
    expect(navigation.query()).toBe("page=2");
  });

  it("filters by status through the URL", async () => {
    renderWithProviders(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: u.users.columns.status }));
    await user.click(await screen.findByRole("option", { name: u.status.inactive }));
    expect(navigation.query()).toBe("status=inactive");
  });
});

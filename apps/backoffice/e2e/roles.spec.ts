import type { Page } from "@playwright/test";

import {
  JOEL,
  MARIA,
  expect,
  expectStatus,
  nextStep,
  openCase,
  requestBooking,
  submitApplication,
  test,
} from "./fixtures";
import type { StaffKey } from "./staff";

// browser-tests › Segregation of duties in the browser (mechanics 1).

test("Maker cannot check their own booking", async ({ as }) => {
  const reference = await submitApplication(await as("paolo"), MARIA);
  const marco = await as("marco");
  await openCase(marco, reference);
  await requestBooking(marco);
  await marco.reload();

  await expect(nextStep(marco).getByRole("button", { name: "Book and disburse" })).toHaveCount(0);
  await expect(nextStep(marco)).toContainText(
    "You requested this booking. A second person must check it before it is booked.",
  );
});

/**
 * What each seeded role's sidebar shows (openspec/specs/backoffice-navigation, from the seeded
 * permissions in packages/base/src/access/seed.ts): groups, sections, and Configuration links.
 */
const SIDEBAR: Record<
  Exclude<StaffKey, "rina">,
  { groups: string[]; sections: string[]; configuration: string[] }
> = {
  paolo: {
    groups: ["Operations", "Administration", "Shortcuts"],
    sections: ["My work", "Closing and booking", "Configuration"],
    configuration: ["Products"],
  },
  ben: {
    groups: ["Operations", "Oversight", "Shortcuts"],
    sections: ["My work", "Closing and booking", "Reports"],
    configuration: [],
  },
  marco: {
    groups: ["Operations"],
    sections: ["My work", "Closing and booking"],
    configuration: [],
  },
  lara: { groups: ["Operations"], sections: ["My work", "Closing and booking"], configuration: [] },
  leo: {
    groups: ["Oversight", "Administration"],
    sections: ["Reports", "Compliance", "Configuration"],
    configuration: ["Products", "Decisioning", "Users and roles", "Simulated services"],
  },
  diane: {
    groups: ["Operations", "Oversight", "Administration"],
    sections: ["My work", "Closing and booking", "Reports", "Compliance", "Configuration"],
    configuration: ["Products", "Decisioning", "Users and roles"],
  },
};
const ALL_GROUPS = ["Operations", "Oversight", "Administration", "Shortcuts"];
const ALL_SECTIONS = ["My work", "Closing and booking", "Reports", "Compliance", "Configuration"];

async function expectSidebar(page: Page, expected: (typeof SIDEBAR)[keyof typeof SIDEBAR]) {
  await page.goto("/");
  const sidebar = page.locator('[data-sidebar="sidebar"]');
  await expect(sidebar.getByRole("link", { name: "Dashboard" }).first()).toBeVisible();
  for (const group of ALL_GROUPS) {
    const label = sidebar.locator('[data-sidebar="group-label"]', { hasText: group });
    await expect(label, group).toHaveCount(expected.groups.includes(group) ? 1 : 0);
  }
  for (const section of ALL_SECTIONS) {
    // A section may carry a count badge ("Closing and booking 1"), so match the start.
    const button = sidebar.getByRole("button", { name: new RegExp(`^${section}`) });
    await expect(button, section).toHaveCount(expected.sections.includes(section) ? 1 : 0);
  }
  if (expected.configuration.length) {
    const configuration = sidebar.getByRole("button", { name: "Configuration", exact: true });
    if ((await configuration.getAttribute("aria-expanded")) !== "true") await configuration.click();
    const links = sidebar.locator('[data-sidebar="menu-sub-button"]');
    for (const item of ["Products", "Decisioning", "Users and roles", "Simulated services"]) {
      await expect(links.filter({ hasText: item }), item).toHaveCount(
        expected.configuration.includes(item) ? 1 : 0,
      );
    }
  }
}

test("Compliance is read-only", async ({ as }) => {
  const paolo = await as("paolo");
  const referred = await submitApplication(paolo, JOEL);
  const signed = await submitApplication(paolo, MARIA);

  const diane = await as("diane");
  // Showing a masked account number is reading, not acting.
  const actions = (page: Page) =>
    nextStep(page).getByRole("button").filter({ hasNotText: "Show the full account number" });

  await openCase(diane, referred);
  await expectStatus(diane, "referred");
  await expect(nextStep(diane)).toContainText(
    "Waiting for a loan officer's review and recommendation.",
  );
  await expect(actions(diane)).toHaveCount(0);

  await openCase(diane, signed);
  await expectStatus(diane, "signed");
  await expect(actions(diane)).toHaveCount(0);
});

test("Navigation by role", async ({ as }) => {
  for (const [who, expected] of Object.entries(SIDEBAR)) {
    await test.step(who, async () => {
      await expectSidebar(await as(who as StaffKey), expected);
    });
  }
});

test("No access page", async ({ as }) => {
  const paolo = await as("paolo");
  await paolo.goto("/configuration/users-roles");
  await expect(paolo.getByText("You do not have access to users and roles")).toBeVisible();
  await expect(paolo.getByRole("main").getByRole("table")).toHaveCount(0);
});

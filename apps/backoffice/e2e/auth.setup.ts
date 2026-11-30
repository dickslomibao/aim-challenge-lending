import { expect, test as setup } from "@playwright/test";

import { STAFF, sessionFile } from "./staff";

/**
 * Signs in through /login once per seeded user and keeps the session for the journeys
 * (design D4). This also exercises the demo sign-in itself.
 */
for (const [key, person] of Object.entries(STAFF)) {
  setup(`sign in as ${person.name}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("combobox", { name: "Account" }).click();
    await page.getByRole("option", { name: new RegExp(person.name) }).click();
    await page.getByLabel("Password").fill("12345678");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole("button", { name: new RegExp(person.name) })).toBeVisible();
    await page.context().storageState({ path: sessionFile(key as keyof typeof STAFF) });
  });
}

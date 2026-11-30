import { rmSync } from "node:fs";

import { test as base, expect, type Page } from "@playwright/test";

import { WEB_URL } from "./stack";
import { sessionFile, type StaffKey } from "./staff";

/** Simulator keys (packages/contracts/src/simulators.ts) and their headings on the screen. */
export const SIMULATORS = {
  bureau: "Credit bureau",
  kycAml: "KYC and AML",
  coreCustomer: "Core banking customer profile",
  coreCatalogue: "Core banking catalogue",
  eSignature: "E-signature",
  coreBooking: "Core banking loan booking",
} as const;
export type SimulatorKey = keyof typeof SIMULATORS;

/** Status labels from messages/en.json › applications.status. */
export const STATUS = {
  approved: "Approved",
  referred: "Referred",
  declined: "Declined",
  signed: "Signed",
  booking_requested: "Booking requested",
  booking_failed: "Booking failed",
  booked: "Disbursed",
  recommended: "Awaiting approval",
} as const;
export type Status = keyof typeof STATUS;

type Fixtures = {
  /** A page signed in as one of the seeded staff, in its own browser context. */
  as: (who: StaffKey) => Promise<Page>;
  /** Runs around every test: puts every simulator back to Working afterwards. */
  resetSimulators: void;
};

export const test = base.extend<Fixtures>({
  as: async ({ browser, viewport }, use, testInfo) => {
    const pages = new Map<StaffKey, Page>();
    // Playwright records video only for its own context, so each role's context records its
    // own; the videos are kept (attached to the report) only when the test fails.
    const videoDir = testInfo.outputPath("videos");
    await use(async (who) => {
      const open = pages.get(who);
      if (open) return open;
      const context = await browser.newContext({
        storageState: sessionFile(who),
        viewport,
        recordVideo: { dir: videoDir, size: viewport ?? undefined },
      });
      const page = await context.newPage();
      pages.set(who, page);
      return page;
    });
    const failed = testInfo.status !== testInfo.expectedStatus;
    for (const [who, page] of pages) {
      const video = page.video();
      await page.context().close();
      if (failed && video) {
        await testInfo.attach(`video (${who})`, {
          path: await video.path(),
          contentType: "video/webm",
        });
      }
    }
    if (!failed) rmSync(videoDir, { recursive: true, force: true });
  },
  /**
   * Clean-up, not behaviour under test (design D6): every simulator back to Working after each
   * test, even a failed one, through the backoffice proxy as Leo.
   */
  resetSimulators: [
    async ({ playwright }, use) => {
      await use();
      const leo = await playwright.request.newContext({
        baseURL: WEB_URL,
        storageState: sessionFile("leo"),
        extraHTTPHeaders: { Origin: WEB_URL },
      });
      for (const key of Object.keys(SIMULATORS)) {
        const response = await leo.patch(`/api/simulated-services/${key}`, {
          data: { mode: "ok" },
        });
        expect(response.ok(), `reset ${key}: ${response.status()}`).toBeTruthy();
      }
      await leo.dispose();
    },
    { auto: true },
  ],
});

export { expect };

export type NewApplication = {
  applicant: "Maria Santos" | "Joel Reyes" | "Rosa Villanueva";
  amount: string;
  tenor: string;
  income: string;
  purpose?: string;
};

/** Fills the new application form (without submitting). */
export async function fillApplication(page: Page, app: Partial<NewApplication>) {
  await page.goto("/applications?new=1");
  if (app.applicant) {
    await page.getByRole("combobox", { name: "Applicant" }).click();
    await page.getByRole("option", { name: app.applicant }).click();
  }
  if (app.amount) await page.getByLabel("Amount").fill(app.amount);
  if (app.tenor) await page.getByLabel("Tenor (months)").fill(app.tenor);
  await page.getByLabel("Purpose").fill(app.purpose ?? "Home improvement");
  if (app.income) await page.getByLabel("Declared monthly income").fill(app.income);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
}

/** Submits an application as the loan officer and returns its reference (e.g. APP-1004). */
export async function submitApplication(page: Page, app: NewApplication): Promise<string> {
  await fillApplication(page, app);
  await page.getByRole("button", { name: "Submit application" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Submit", exact: true }).click();
  // fillApplication starts from a fresh page load, so exactly one "submitted" toast can be on
  // screen; insisting on one means a stale toast can never hand back the wrong case.
  const toast = page.getByText(/APP-\d+ submitted:/);
  await expect(toast).toHaveCount(1, { timeout: 30_000 });
  const reference = (await toast.textContent())?.match(/APP-\d+/)?.[0];
  if (!reference) throw new Error("No application reference in the toast");
  return reference;
}

/** Opens a case from the Applications list by its reference. */
export async function openCase(page: Page, reference: string) {
  await page.goto(`/applications?q=${reference}`);
  await page.getByRole("link", { name: `Open application ${reference}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(reference) })).toBeVisible();
}

/** The page-level status badge (next to the case title). */
export const caseStatus = (page: Page) => page.getByRole("main").locator("[data-status]").first();

export async function expectStatus(page: Page, status: Status) {
  await expect(caseStatus(page)).toHaveAttribute("data-status", status);
  await expect(caseStatus(page)).toHaveText(STATUS[status]);
}

/** Switches a simulated service on Configuration › Simulated services (as Leo). */
export async function switchSimulator(
  page: Page,
  key: SimulatorKey,
  mode: "Working" | "Outage" | "Timeout",
) {
  await page.goto("/configuration/simulated-services");
  const radio = page
    .getByRole("region", { name: SIMULATORS[key], exact: true })
    .getByRole("radio", { name: mode });
  await radio.click();
  await expect(radio).toBeChecked();
  await expect(page.getByText(`${SIMULATORS[key]} switched to`).last()).toBeVisible();
}

/** Opens one of the case tabs (Summary, Decision details, History, Repayment schedule…). */
export async function openTab(page: Page, name: RegExp | string) {
  await page.getByRole("tab", { name }).click();
}

/** The case's Next step panel, where every action lives. */
export const nextStep = (page: Page) => page.getByRole("region", { name: "Next step" });

export type Recommendation =
  | { kind: "counter-offer"; amount: string; tenor: string; reason: RegExp; note: string }
  | { kind: "approve"; reason: RegExp; note: string }
  | { kind: "decline"; reason?: RegExp; note: string };

/**
 * Loan officer: recommends on a referred case from the Recommendation panel. Returns the chosen
 * reason option's text (code · wording).
 */
export async function recommend(page: Page, rec: Recommendation): Promise<string> {
  const button = {
    "counter-offer": "Counter-offer",
    approve: "Approve as requested",
    decline: "Decline",
  };
  await nextStep(page)
    .getByRole("region", { name: "Recommendation" })
    .getByRole("button", { name: button[rec.kind], exact: true })
    .click();
  const dialog = page.getByRole("alertdialog");
  if (rec.kind === "counter-offer") {
    await dialog.getByRole("textbox", { name: "Amount" }).fill(rec.amount);
    await dialog.getByRole("textbox", { name: "Tenor (months)" }).fill(rec.tenor);
  }
  await dialog.getByRole("combobox", { name: "Reason code" }).click();
  const option = rec.reason
    ? page.getByRole("option", { name: rec.reason })
    : page.getByRole("option").first();
  const reason = (await option.textContent()) ?? "";
  await option.click();
  await dialog.getByRole("textbox", { name: "Note" }).fill(rec.note);
  await dialog.getByRole("button", { name: "Submit recommendation" }).click();
  await expect(dialog).toBeHidden();
  return reason;
}

/** Approver: Approve, Decline or Return to officer, confirmed in the modal. */
export async function decide(
  page: Page,
  action: "Approve" | "Decline" | "Return to officer",
  reason = "",
) {
  await nextStep(page).getByRole("button", { name: action, exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  if (reason) await dialog.getByRole("textbox").fill(reason);
  await dialog.getByRole("button", { name: action, exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Loan operations: Marco requests booking, confirmed in the modal. */
export async function requestBooking(page: Page) {
  await nextStep(page).getByRole("button", { name: "Request booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Request booking" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
}

/** Booking checker: Lara books and disburses, confirmed in the modal. */
export async function bookAndDisburse(page: Page) {
  await nextStep(page).getByRole("button", { name: "Book and disburse" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Book and disburse" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
}

export const MARIA = {
  applicant: "Maria Santos",
  amount: "150000",
  tenor: "24",
  income: "78000",
} as const satisfies NewApplication;

export const JOEL = {
  applicant: "Joel Reyes",
  amount: "200000",
  tenor: "36",
  income: "60000",
} as const satisfies NewApplication;

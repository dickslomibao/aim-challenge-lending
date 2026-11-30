import type { Page } from "@playwright/test";

import {
  JOEL,
  decide,
  expect,
  expectStatus,
  nextStep,
  openCase,
  openTab,
  recommend,
  submitApplication,
  test,
} from "./fixtures";

// browser-tests › Referral outcomes in the browser (mechanics 4).

const counterOffer = (amount: string) =>
  ({
    kind: "counter-offer",
    amount,
    tenor: "36",
    reason: /CO_THIN_FILE_LIMIT/,
    note: "Lower amount while the credit history is short.",
  }) as const;

/** Joel's application, referred, opened by Paolo. */
async function referredJoel(paolo: Page) {
  const reference = await submitApplication(paolo, JOEL);
  await openCase(paolo, reference);
  await expectStatus(paolo, "referred");
  return reference;
}

const historyItems = (page: Page) =>
  page.getByRole("region", { name: "Activity" }).getByRole("listitem");

test("Information requested and received", async ({ as }) => {
  const paolo = await as("paolo");
  await referredJoel(paolo);
  const info = nextStep(paolo).getByRole("region", { name: "Information from the borrower" });

  await info.getByRole("button", { name: "Request information" }).click();
  let dialog = paolo.getByRole("alertdialog");
  await dialog.getByRole("checkbox", { name: "3 months of bank statements" }).check();
  await dialog.getByRole("checkbox", { name: "3 latest payslips" }).check();
  await dialog.getByRole("button", { name: "Record request" }).click();
  await expect(dialog).toBeHidden();

  await info.getByRole("button", { name: "Record received" }).click();
  dialog = paolo.getByRole("alertdialog");
  await dialog.getByRole("checkbox", { name: "3 months of bank statements" }).check();
  await dialog.getByRole("textbox", { name: /Verified monthly income/ }).fill("60000");
  await dialog.getByRole("button", { name: "Record received" }).click();
  await expect(dialog).toBeHidden();

  const items = info.getByRole("listitem");
  await expect(items.filter({ hasText: "3 months of bank statements" })).toContainText("Received");
  await expect(items.filter({ hasText: "3 latest payslips" })).toContainText("Waiting");
  await expectStatus(paolo, "referred");

  await openTab(paolo, /^History/);
  const history = historyItems(paolo).filter({ hasText: "Paolo Tan" });
  await expect(history.filter({ hasText: /payslips/ })).not.toHaveCount(0);
  await expect(history.filter({ hasText: "₱60,000" })).toHaveCount(1);
});

test("Who acts next on a referred case", async ({ as }) => {
  const reference = await referredJoel(await as("paolo"));

  const rina = await as("rina");
  await openCase(rina, reference);
  await expect(nextStep(rina).getByRole("code").filter({ hasText: "REF_THIN_FILE" })).toBeVisible();
  await expect(nextStep(rina)).toContainText(
    "A loan officer requests information and recommends next.",
  );
  await expect(nextStep(rina).getByRole("button")).toHaveCount(0);

  const marco = await as("marco");
  await openCase(marco, reference);
  await expect(nextStep(marco).getByRole("button")).toHaveCount(0);
  await expect(nextStep(marco)).toContainText(
    "Waiting for a loan officer's review and recommendation.",
  );
});

test("Approve recommendation with an override reason", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await referredJoel(paolo);
  await recommend(paolo, {
    kind: "approve",
    reason: /OVR_INCOME_VERIFIED/,
    note: "Income verified from bank statements.",
  });
  await expectStatus(paolo, "recommended");
  await expect(nextStep(paolo)).toContainText("₱200,000 over 36 months");
  await expect(nextStep(paolo)).toContainText("OVR_INCOME_VERIFIED");

  const rina = await as("rina");
  await openCase(rina, reference);
  await decide(rina, "Approve");
  await expectStatus(rina, "signed");
  await openTab(rina, /^History/);
  await expect(historyItems(rina).filter({ hasText: "Rina Aquino" })).not.toHaveCount(0);
  await expect(rina.getByRole("main")).toContainText("₱200,000");
});

test("Approver declines a recommendation", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await referredJoel(paolo);
  await recommend(paolo, counterOffer("120000"));

  const rina = await as("rina");
  await openCase(rina, reference);
  await decide(rina, "Decline", "Employment could not be confirmed.");
  await expectStatus(rina, "declined");
  await openTab(rina, /^History/);
  await expect(
    historyItems(rina).filter({ hasText: "Employment could not be confirmed." }),
  ).toContainText("Rina Aquino");
});

test("Returned to the officer, then a second recommendation", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await referredJoel(paolo);
  await recommend(paolo, counterOffer("120000"));

  const rina = await as("rina");
  await openCase(rina, reference);
  await decide(rina, "Return to officer", "Check the employer");
  await expectStatus(rina, "referred");

  await openCase(paolo, reference);
  const earlier = nextStep(paolo).getByRole("region", { name: "Earlier recommendations" });
  const round1 = earlier.getByRole("listitem").filter({ hasText: "Round 1" });
  await expect(round1).toContainText("₱120,000");
  await expect(round1).toContainText("Returned by Rina Aquino");
  await expect(round1).toContainText("Reason for return: Check the employer");

  await recommend(paolo, counterOffer("100000"));
  await expectStatus(paolo, "recommended");
  await expect(nextStep(paolo)).toContainText("₱100,000 over 36 months");
  await expect(earlier.getByRole("listitem").filter({ hasText: "Round 1" })).toBeVisible();

  const ben = await as("ben");
  await openCase(ben, reference);
  await expect(nextStep(ben).getByRole("button", { name: "Approve", exact: true })).toBeEnabled();
  await decide(ben, "Approve");
  await expectStatus(ben, "signed");
  await expect(ben.getByRole("main")).toContainText("₱100,000");
  await openTab(ben, /^History/);
  await expect(historyItems(ben).filter({ hasText: "Ben Ocampo" })).not.toHaveCount(0);
});

test("Decline recommendation confirmed", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await referredJoel(paolo);
  const reason = await recommend(paolo, {
    kind: "decline",
    note: "Income does not cover the loan.",
  });
  const code = reason.split(" · ")[0];

  const ben = await as("ben");
  await openCase(ben, reference);
  await expect(nextStep(ben)).toContainText("Above your ₱100,000 limit.");
  for (const button of await nextStep(ben).getByRole("button").all()) {
    await expect(button).toBeDisabled();
  }

  const rina = await as("rina");
  await openCase(rina, reference);
  const panel = nextStep(rina);
  await expect(panel.getByRole("button", { name: "Return to officer" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Decline", exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "Confirm decline" }).click();
  const dialog = rina.getByRole("alertdialog");
  await expect(dialog).toContainText(code);
  await dialog.getByRole("button", { name: "Confirm decline" }).click();
  await expect(dialog).toBeHidden();
  await expectStatus(rina, "declined");
});

test("Approvals list", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await referredJoel(paolo);
  await recommend(paolo, counterOffer("120000"));

  const rina = await as("rina");
  await rina.goto("/work/approvals");
  const row = rina.getByRole("row").filter({ hasText: reference });
  await expect(row).toContainText("₱120,000");
  await expect(row).toContainText("Paolo Tan");
  await expect(row).toContainText(/within/i);
  await row.getByRole("link").first().click();
  await expect(rina.getByRole("heading", { level: 1, name: new RegExp(reference) })).toBeVisible();
});

test("An override needs a reason", async ({ as }) => {
  const paolo = await as("paolo");
  await referredJoel(paolo);
  await nextStep(paolo).getByRole("button", { name: "Approve as requested" }).click();
  const dialog = paolo.getByRole("alertdialog");

  await dialog.getByRole("combobox", { name: "Reason code" }).click();
  const options = paolo.getByRole("option");
  await expect(options).not.toHaveCount(0);
  for (const option of await options.all()) await expect(option).toHaveText(/^OVR_/);
  await paolo.keyboard.press("Escape");

  await dialog.getByRole("textbox", { name: "Note" }).fill("Income verified from bank statements.");
  await dialog.getByRole("button", { name: "Submit recommendation" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose a reason code.");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expectStatus(paolo, "referred");
});

test("Counter-offer outside the product limits", async ({ as }) => {
  const paolo = await as("paolo");
  await referredJoel(paolo);
  await nextStep(paolo).getByRole("button", { name: "Counter-offer" }).click();
  const dialog = paolo.getByRole("alertdialog");
  await dialog.getByRole("textbox", { name: "Amount" }).fill("600000");
  await dialog.getByRole("textbox", { name: "Tenor (months)" }).fill("36");
  await dialog.getByRole("combobox", { name: "Reason code" }).click();
  await paolo.getByRole("option", { name: /CO_THIN_FILE_LIMIT/ }).click();
  await dialog.getByRole("textbox", { name: "Note" }).fill("Higher amount requested.");
  await dialog.getByRole("button", { name: "Submit recommendation" }).click();

  await expect(dialog.getByRole("alert")).toHaveText("Outside the product's amount range.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await paolo.reload();
  await expectStatus(paolo, "referred");
  await expect(nextStep(paolo).getByRole("region", { name: "Recommendation" })).toBeVisible();
});

test("Recommender sees who decides next", async ({ as }) => {
  const paolo = await as("paolo");
  await referredJoel(paolo);
  await recommend(paolo, counterOffer("120000"));
  await paolo.reload();

  await expectStatus(paolo, "recommended");
  await expect(nextStep(paolo)).toContainText("₱120,000 over 36 months");
  for (const action of ["Approve", "Decline", "Return to officer"]) {
    await expect(nextStep(paolo).getByRole("button", { name: action, exact: true })).toHaveCount(0);
  }
});

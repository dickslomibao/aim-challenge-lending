import {
  JOEL,
  expect,
  expectStatus,
  fillApplication,
  nextStep,
  openCase,
  submitApplication,
  test,
} from "./fixtures";

// browser-tests › Validation and persistence in the browser (mechanics 2b, 2c).

const submit = "Submit application";

test("Out-of-limit and incomplete application", async ({ as }) => {
  const paolo = await as("paolo");
  await paolo.goto("/applications");
  const before = await paolo.getByRole("link", { name: /^Open application APP-/ }).count();

  await fillApplication(paolo, {
    applicant: "Maria Santos",
    amount: "10000",
    tenor: "48",
    income: "78000",
  });
  await paolo.getByRole("button", { name: submit }).click();
  await expect(paolo.getByText("Enter an amount from ₱20,000 to ₱500,000.")).toBeVisible();
  await expect(paolo.getByText("Enter a whole number of months from 6 to 36.")).toBeVisible();
  await expect(paolo.getByRole("alertdialog")).toHaveCount(0);

  // The same form with no applicant chosen.
  await fillApplication(paolo, { amount: "150000", tenor: "24", income: "78000" });
  await paolo.getByRole("button", { name: submit }).click();
  await expect(paolo.getByRole("combobox", { name: "Applicant" })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(paolo.getByText("Required.").first()).toBeVisible();
  await expect(paolo.getByRole("alertdialog")).toHaveCount(0);

  await paolo.goto("/applications");
  await expect(paolo.getByRole("link", { name: /^Open application APP-/ })).toHaveCount(before);
});

test("Letters never reach a number field", async ({ as }) => {
  const paolo = await as("paolo");
  await paolo.goto("/applications?new=1");
  const amount = paolo.getByLabel("Amount");
  const tenor = paolo.getByLabel("Tenor (months)");
  await amount.pressSequentially("15a0,000");
  await tenor.pressSequentially("2x4");
  await expect(amount).toHaveValue("150,000");
  await expect(tenor).toHaveValue("24");
  // The peso sign sits beside the amount.
  const amountGroup = paolo.getByRole("group").filter({ has: amount }).last();
  await expect(amountGroup.getByText("₱", { exact: true })).toBeVisible();
});

test("Status survives a refresh", async ({ as, browser }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, JOEL);
  await openCase(paolo, reference);
  await expectStatus(paolo, "referred");

  await paolo.reload();
  await expectStatus(paolo, "referred");
  await expect(nextStep(paolo).getByRole("code")).toHaveText(["REF_GREY_ZONE", "REF_THIN_FILE"]);

  // A new browser session: Paolo signs in again from the sign-in page.
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto("/login");
  await fresh.getByRole("combobox", { name: "Account" }).click();
  await fresh.getByRole("option", { name: /Paolo Tan/ }).click();
  await fresh.getByLabel("Password").fill("12345678");
  await fresh.getByRole("button", { name: "Sign in" }).click();
  await expect(fresh).not.toHaveURL(/\/login/);
  await openCase(fresh, reference);
  await expectStatus(fresh, "referred");
  await expect(nextStep(fresh).getByRole("code")).toHaveText(["REF_GREY_ZONE", "REF_THIN_FILE"]);
  await fresh.context().close();
});

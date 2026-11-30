import {
  MARIA,
  bookAndDisburse,
  expect,
  expectStatus,
  nextStep,
  openCase,
  openTab,
  requestBooking,
  submitApplication,
  test,
} from "./fixtures";

// browser-tests › F1 journey in the browser (PRD F1).
test("Maria auto-approved and booked", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, MARIA);

  // Approved by the decision, then signed automatically on approval.
  await openCase(paolo, reference);
  await expectStatus(paolo, "signed");
  const decision = paolo.getByRole("region", { name: "Decision" });
  await expect(decision.getByText("Approved", { exact: true })).toBeVisible();
  await expect(decision.getByText("Auto-approved")).toBeVisible();

  const marco = await as("marco");
  await openCase(marco, reference);
  await requestBooking(marco);
  await expectStatus(marco, "booking_requested");

  const lara = await as("lara");
  await openCase(lara, reference);
  await bookAndDisburse(lara);
  await expectStatus(lara, "booked");
  const account = lara.getByRole("region", { name: "Loan account" });
  await expect(account.getByText("Booked in core and ₱150,000 disbursed.")).toBeVisible();
  await expect(account.getByText(/^LN-\d+$/)).toBeVisible();
  await expect(account.getByText(/^DSB-\d+$/)).toBeVisible();
  await expect(nextStep(lara)).toBeHidden();

  await openTab(lara, "Repayment schedule");
  const schedule = lara.getByRole("region", { name: "Repayment schedule" });
  await expect(schedule.getByText("Reconciles with the signed terms:")).toBeVisible();
  await expect(schedule.getByText(/^24 instalments/)).toBeVisible();
  // The table body holds one row per instalment (the header and totals are separate).
  await expect(schedule.getByRole("rowgroup").nth(1).getByRole("row")).toHaveCount(24);

  await openTab(lara, /^History/);
  const history = lara.getByRole("region", { name: "Activity" }).getByRole("listitem");
  await expect(history.filter({ hasText: "Submitted the application" })).toContainText("Paolo Tan");
  await expect(history.filter({ hasText: "Decided: Approved" })).toBeVisible();
  await expect(history.filter({ hasText: "Accepted and e-signed by Maria Santos" })).toBeVisible();
  await expect(history.filter({ hasText: "Booking requested" })).toContainText("Marco Bautista");
  await expect(history.filter({ hasText: "Booked and disbursed" })).toContainText("Lara Gomez");
});

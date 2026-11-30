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
  switchSimulator,
  test,
} from "./fixtures";

// browser-tests › Failure and retry journeys in the browser (mechanics 6a).

test("Bureau outage refers", async ({ as }) => {
  await switchSimulator(await as("leo"), "bureau", "Outage");

  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, MARIA);
  await openCase(paolo, reference);
  await expectStatus(paolo, "referred");
  await expect(
    nextStep(paolo).getByRole("listitem").filter({ hasText: "REF_BUREAU_UNAVAILABLE" }),
  ).toBeVisible();
  await expect(
    paolo
      .getByRole("main")
      .getByRole("definition")
      .filter({ hasText: /^Grade/ }),
  ).toHaveCount(0);
});

test("Core booking timeout, then a safe retry", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, MARIA);
  const marco = await as("marco");
  await openCase(marco, reference);
  await requestBooking(marco);

  const leo = await as("leo");
  await switchSimulator(leo, "coreBooking", "Timeout");

  const lara = await as("lara");
  await openCase(lara, reference);
  await bookAndDisburse(lara);
  await expectStatus(lara, "booking_failed");
  await expect(nextStep(lara)).toContainText("Core banking did not answer in time.");
  const retry = nextStep(lara).getByRole("button", { name: "Retry booking" });
  await expect(retry).toBeEnabled();

  await switchSimulator(leo, "coreBooking", "Working");
  await lara.reload();
  await retry.click();
  await lara.getByRole("alertdialog").getByRole("button", { name: "Retry booking" }).click();
  await expectStatus(lara, "booked");
  const account = lara.getByRole("region", { name: "Loan account" });
  await expect(account.getByText(/^LN-\d+$/)).toHaveCount(1);
  await expect(account.getByText(/^DSB-\d+$/)).toHaveCount(1);

  await openTab(lara, /^History/);
  const history = lara.getByRole("region", { name: "Activity" }).getByRole("listitem");
  await expect(history.filter({ hasText: /Booking failed/i })).toHaveCount(1);
  await expect(history.filter({ hasText: "Booked and disbursed" })).toHaveCount(1);

  await openTab(lara, "Repayment schedule");
  const schedule = lara.getByRole("region", { name: "Repayment schedule" });
  await expect(schedule.getByRole("table")).toHaveCount(1);
  await expect(schedule.getByRole("rowgroup").nth(1).getByRole("row")).toHaveCount(24);
});

test("Core booking outage, then a retry from Booking exceptions", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, MARIA);
  const marco = await as("marco");
  await openCase(marco, reference);
  await requestBooking(marco);

  const leo = await as("leo");
  await switchSimulator(leo, "coreBooking", "Outage");

  const lara = await as("lara");
  await openCase(lara, reference);
  await bookAndDisburse(lara);
  await expectStatus(lara, "booking_failed");
  await expect(nextStep(lara).getByRole("alert")).toContainText(
    "Core banking was unavailable, so nothing was booked or disbursed twice.",
  );

  await lara.goto("/closing/exceptions");
  const row = lara.getByRole("row").filter({ hasText: reference });
  await expect(row).toContainText("Core banking unavailable");
  await expect(row).toContainText("Marco Bautista · Lara Gomez");

  await switchSimulator(leo, "coreBooking", "Working");
  await row.getByRole("link", { name: `Open application ${reference}` }).click();
  await nextStep(lara).getByRole("button", { name: "Retry booking" }).click();
  await lara.getByRole("alertdialog").getByRole("button", { name: "Retry booking" }).click();
  await expectStatus(lara, "booked");
  await expect(
    lara.getByRole("region", { name: "Loan account" }).getByText(/^LN-\d+$/),
  ).toHaveCount(1);
});

test("E-signature outage, then a retry", async ({ as }) => {
  const leo = await as("leo");
  await switchSimulator(leo, "eSignature", "Outage");

  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, MARIA);
  await openCase(paolo, reference);
  await expectStatus(paolo, "approved");
  await openTab(paolo, /^History/);
  await expect(
    paolo
      .getByRole("region", { name: "Activity" })
      .getByRole("listitem")
      .filter({ hasText: /fail/i }),
  ).toHaveCount(1);

  await switchSimulator(leo, "eSignature", "Working");
  await openCase(paolo, reference);
  await nextStep(paolo).getByRole("button", { name: "Retry sending" }).click();
  await paolo.getByRole("alertdialog").getByRole("button", { name: "Retry sending" }).click();
  await expectStatus(paolo, "signed");
});

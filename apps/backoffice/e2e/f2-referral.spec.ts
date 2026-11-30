import {
  JOEL,
  bookAndDisburse,
  decide,
  expect,
  expectStatus,
  nextStep,
  openCase,
  recommend,
  requestBooking,
  submitApplication,
  test,
} from "./fixtures";

// browser-tests › F2 journey in the browser (PRD F2).
test("Joel referred, counter-offered and booked", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, JOEL);
  await openCase(paolo, reference);
  await expectStatus(paolo, "referred");
  const triggers = nextStep(paolo).getByRole("listitem");
  await expect(triggers.filter({ hasText: "REF_GREY_ZONE" })).toBeVisible();
  await expect(triggers.filter({ hasText: "REF_THIN_FILE" })).toBeVisible();

  await recommend(paolo, {
    kind: "counter-offer",
    amount: "120000",
    tenor: "36",
    reason: /CO_THIN_FILE_LIMIT/,
    note: "Lower amount while the credit history is short.",
  });
  await expectStatus(paolo, "recommended");
  await expect(nextStep(paolo)).toContainText(
    "₱120,000 over 36 months at 1.60% a month, ₱5,253.33 a month",
  );

  const rina = await as("rina");
  await openCase(rina, reference);
  await decide(rina, "Approve");
  await expectStatus(rina, "signed");
  await expect(rina.getByRole("main")).toContainText("₱5,253.33");

  const marco = await as("marco");
  await openCase(marco, reference);
  await requestBooking(marco);
  const lara = await as("lara");
  await openCase(lara, reference);
  await bookAndDisburse(lara);
  await expectStatus(lara, "booked");
  await expect(lara.getByRole("region", { name: "Loan account" })).toContainText(
    "Booked in core and ₱120,000 disbursed.",
  );
});

test("Approver above their limit", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, JOEL);
  await openCase(paolo, reference);
  await recommend(paolo, {
    kind: "counter-offer",
    amount: "120000",
    tenor: "36",
    reason: /CO_THIN_FILE_LIMIT/,
    note: "Lower amount while the credit history is short.",
  });

  const ben = await as("ben");
  await openCase(ben, reference);
  const panel = nextStep(ben);
  await expect(
    panel.getByText("Above your ₱100,000 limit. An approver with a higher limit must decide."),
  ).toBeVisible();
  for (const action of ["Approve", "Decline", "Return to officer"]) {
    await expect(panel.getByRole("button", { name: action, exact: true })).toBeDisabled();
  }
});

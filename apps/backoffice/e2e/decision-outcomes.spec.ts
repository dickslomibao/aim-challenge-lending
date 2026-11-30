import {
  JOEL,
  expect,
  expectStatus,
  nextStep,
  openCase,
  submitApplication,
  switchSimulator,
  test,
} from "./fixtures";

// browser-tests › Automated decision outcomes in the browser (mechanics 3).

test("Knockout decline", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, {
    applicant: "Rosa Villanueva",
    amount: "100000",
    tenor: "12",
    income: "90000",
  });
  await openCase(paolo, reference);
  await expectStatus(paolo, "declined");
  const decision = paolo.getByRole("region", { name: "Decision" });
  const codes = decision.getByRole("code");
  await expect(codes).toHaveCount(1);
  await expect(codes).toHaveText("KO_SANCTIONS");
  await expect(nextStep(paolo).getByRole("button")).toHaveCount(0);
});

test("Amount above the auto-approve limit", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, {
    applicant: "Maria Santos",
    amount: "350000",
    tenor: "36",
    income: "150000",
  });
  await openCase(paolo, reference);
  await expectStatus(paolo, "referred");
  await expect(
    nextStep(paolo).getByRole("listitem").filter({ hasText: "REF_AMOUNT_ABOVE_AUTO" }),
  ).toBeVisible();
});

test("KYC timeout refers", async ({ as }) => {
  await switchSimulator(await as("leo"), "kycAml", "Timeout");

  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, JOEL);
  await openCase(paolo, reference);
  await expectStatus(paolo, "referred");
  await expect(
    nextStep(paolo).getByRole("listitem").filter({ hasText: "REF_KYC_UNAVAILABLE" }),
  ).toBeVisible();
});

import { JOEL, expect, nextStep, openCase, openTab, submitApplication, test } from "./fixtures";

// browser-tests › Decision record in the browser (mechanics 3d).
test("Decision details show the record", async ({ as }) => {
  const paolo = await as("paolo");
  const reference = await submitApplication(paolo, JOEL);
  await openCase(paolo, reference);

  await expect(paolo.getByRole("region", { name: "Decision" })).toContainText("Rule set v1");
  await expect(
    nextStep(paolo).getByRole("listitem").filter({ hasText: "REF_GREY_ZONE" }),
  ).toContainText("Score in the referral band (600 to 699)");

  await openTab(paolo, "Decision details");

  const inputs = paolo.getByRole("region", { name: "Inputs used" });
  await expect(inputs.getByRole("term")).toContainText([
    "Application date",
    "Age",
    "Debt-to-income",
    "Bureau file",
    "KYC and AML",
  ]);
  await expect(inputs).toContainText("thin file");

  const rules = paolo.getByRole("region", { name: "Rule results" });
  await expect(rules.getByRole("row").filter({ hasText: "KO_SANCTIONS" })).toContainText("Passed");
  await expect(rules.getByRole("row").filter({ hasText: "REF_THIN_FILE" })).toContainText("Failed");
  // One row per rule of rule set v1.
  await expect(rules.getByRole("row")).toHaveCount(7);

  const score = paolo.getByRole("region", { name: "How the score was built" });
  const lines = score.getByRole("row");
  await expect(lines.filter({ hasText: "Base" })).toContainText("560");
  await expect(lines.filter({ hasText: "Bureau file" })).toContainText("+5");
  // The lines add up to the score shown on the last row.
  const points = await lines.evaluateAll((rows) =>
    rows.map((row) => row.textContent ?? "").filter((text) => !text.startsWith("Score")),
  );
  const sum = points.reduce((total, text) => total + Number(text.match(/[+-]?\d+$/)?.[0] ?? 0), 0);
  await expect(lines.filter({ hasText: /^Score/ })).toContainText(String(sum));
});

import {
  MARIA,
  bookAndDisburse,
  expect,
  openCase,
  requestBooking,
  submitApplication,
  test,
} from "./fixtures";

// browser-tests › Audit trail in the browser (mechanics 5d, LND-PLT-004).
test("Audit log shows the F1 journey", async ({ as }) => {
  const reference = await submitApplication(await as("paolo"), MARIA);
  const marco = await as("marco");
  await openCase(marco, reference);
  await requestBooking(marco);
  const lara = await as("lara");
  await openCase(lara, reference);
  await bookAndDisburse(lara);

  const diane = await as("diane");
  await diane.goto("/compliance/audit-log");
  await diane.getByRole("searchbox", { name: "Search" }).fill(reference);
  await expect(diane).toHaveURL(new RegExp(`q=${reference}`));

  const rows = diane.getByRole("rowgroup").nth(1).getByRole("row");
  const actions = [
    ["Lara Gomez", "Booked and disbursed"],
    ["Marco Bautista", "Booking requested"],
    ["System", "Accepted and e-signed"],
    ["System", "Sent for e-signature"],
    ["System", "Decided by the system"],
    ["Paolo Tan", "Submitted the application"],
  ];
  await expect(rows).toHaveCount(actions.length);
  for (const [index, [who, action]] of actions.entries()) {
    const row = rows.nth(index);
    await expect(row).toContainText(who);
    await expect(row).toContainText(action);
    await expect(row.getByRole("link", { name: reference })).toBeVisible();
    await expect(row).toContainText(/\w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M/);
  }
  await expect(diane.getByText(/^Chain verified/)).toBeVisible();
});

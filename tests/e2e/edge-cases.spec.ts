import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addExpense, headers, openRoom } from "./helpers";

const expensesList = (page: Page) =>
  page.getByRole("list", { name: "Expenses" }).getByRole("listitem");

test("edit an expense, and see the conflict message when someone else saved first", async ({
  page,
}) => {
  const room = await openRoom(page);
  const rice = await addExpense(page.request, room, 400, "Rice");
  await page.getByRole("link", { name: "History" }).click();

  // A normal edit.
  await expensesList(page)
    .filter({ hasText: "Rice" })
    .getByRole("button", { name: "Edit" })
    .click();
  await expect(page.getByRole("heading", { name: "Edit expense" })).toBeVisible();
  await expect(page.getByLabel("Amount (৳)")).toHaveValue("400");
  await page.getByLabel("Amount (৳)").fill("800");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(expensesList(page).filter({ hasText: "Rice" })).toContainText("৳800");
  await expect(page.getByRole("list", { name: "Change log" })).toContainText("Rafi edited: Rice");

  // Open the form, then another phone saves first (version 2 → 3).
  await expensesList(page)
    .filter({ hasText: "Rice" })
    .getByRole("button", { name: "Edit" })
    .click();
  await page.getByLabel("Amount (৳)").fill("900");
  const other = await page.request.patch(`/api/room/expenses/${rice.id}`, {
    headers: headers(room, room.ids.Tanim as number),
    data: { amount: 650, version: 2 },
  });
  expect(other.status()).toBe(200);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toContainText("Someone else changed this expense");
  await expect(page.getByLabel("Amount (৳)")).toHaveValue("900"); // what I typed is kept
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(expensesList(page).filter({ hasText: "Rice" })).toContainText("৳650");
});

test("restore a deletion from the change log", async ({ page }) => {
  const room = await openRoom(page);
  const gas = await addExpense(page.request, room, 300, "Gas bill");
  const del = await page.request.delete(`/api/room/expenses/${gas.id}`, {
    headers: headers(room, room.ids.Sakib as number),
  });
  expect(del.status()).toBe(200);

  await page.getByRole("link", { name: "History" }).click();
  await expect(expensesList(page)).toHaveCount(0);
  const entry = page
    .getByRole("list", { name: "Change log" })
    .getByRole("listitem")
    .filter({ hasText: "Sakib deleted: Gas bill" });
  await entry.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Restored.")).toBeVisible();
  await expect(expensesList(page)).toHaveCount(1);
  await expect(entry.getByRole("button", { name: "Restore" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Change log" })).toContainText(
    "Rafi restored: Gas bill",
  );
});

test("change log shows 50 entries, then the older ones on request", async ({ page }) => {
  const room = await openRoom(page);
  for (let i = 1; i <= 55; i++) await addExpense(page.request, room, i, `Item ${i}`);
  await page.getByRole("link", { name: "History" }).click();
  const log = page.getByRole("list", { name: "Change log" }).getByRole("listitem");
  await expect(log).toHaveCount(50);
  await expect(log.first()).toContainText("Item 55");
  await page.getByRole("button", { name: "Show older changes" }).click();
  await expect(log).toHaveCount(55);
  await expect(log.last()).toContainText("Item 1");
  await expect(page.getByRole("button", { name: "Show older changes" })).toHaveCount(0);
});

test("no connection: the room shows Try again, a save keeps the input", async ({ page }) => {
  const room = await openRoom(page);

  // Opening the room while offline.
  await page.route("**/api/room", (r) => r.abort("internetdisconnected"));
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Couldn't reach the server");
  await page.unroute("**/api/room");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Who owes what" })).toBeVisible();

  // Saving while offline.
  await page.getByRole("link", { name: "Add expense" }).click();
  await page.getByLabel("Amount (৳)").fill("120");
  await page.getByLabel("What for").fill("Eggs");
  await page.route("**/api/room/expenses", (r) => r.abort("internetdisconnected"));
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByRole("alert")).toContainText("Couldn't reach the server");
  await expect(page.getByLabel("Amount (৳)")).toHaveValue("120");
  await expect(page.getByLabel("What for")).toHaveValue("Eggs");

  // Back online, on a slow network: Saving… is shown and the button is disabled.
  await page.unroute("**/api/room/expenses");
  let calls = 0;
  await page.route("**/api/room/expenses", async (r) => {
    calls++;
    await new Promise((done) => setTimeout(done, 1500));
    await r.continue();
  });
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Who owes what" })).toBeVisible();
  expect(calls).toBe(1);
  expect(await room.ids.Rafi).toBeTruthy();
});

test("Bangla mode: labels, Bangla digits in and out, and it stays after a reload", async ({
  page,
}) => {
  await openRoom(page);
  await page.getByRole("button", { name: "বাংলা" }).click();
  await expect(page.getByRole("heading", { name: "কার কত বাকি" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");

  await page.getByRole("link", { name: "খরচ যোগ" }).click();
  await page.getByLabel("টাকার পরিমাণ (৳)").fill("৪০০"); // typed with Bangla digits
  await page.getByLabel("কী বাবদ").fill("চাল");
  await page.getByRole("button", { name: "খরচ সেভ করুন" }).click();
  await expect(page.getByRole("heading", { name: "হিসাব মেটান" })).toBeVisible();
  const balances = page.getByRole("list", { name: "কার কত বাকি" });
  await expect(balances).toContainText("+৳৩০০");
  await expect(balances).toContainText("−৳১০০");

  await page.reload();
  await expect(page.getByRole("heading", { name: "কার কত বাকি" })).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Who owes what" })).toBeVisible();
});

// WCAG 2.2 A/AA rules, including colour contrast, on every screen in both languages.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
async function scan(page: Page, where: string) {
  const { violations, passes, incomplete } = await new AxeBuilder({ page })
    .withTags(WCAG)
    .analyze();
  const summary = violations.map(
    (v) => `${where}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
  expect(summary, summary.join("\n")).toEqual([]);
  // Prove the contrast rule ran here, and list what axe could not decide (checked by hand in docs/ui.md).
  expect(
    passes.some((r) => r.id === "color-contrast"),
    `${where}: contrast not checked`,
  ).toBe(true);
  for (const r of incomplete)
    console.log(
      `[axe undecided] ${where}: ${r.id} on ${r.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
}

for (const lang of ["en", "bn"] as const) {
  test(`accessibility scan of every screen (${lang})`, async ({ page }) => {
    await page.goto("/");
    if (lang === "bn") await page.getByRole("button", { name: "বাংলা" }).click();
    await scan(page, "create room");
    await page.getByRole("button", { name: lang === "en" ? "Create room" : "রুম খুলুন" }).click();
    await scan(page, "create room with errors");

    const room = await openRoom(page);
    await scan(page, "balances, empty");
    await addExpense(page.request, room, 1000, "Rice");
    await addExpense(page.request, room, 300, "Eggs", room.ids.Tanim);
    await page.reload();
    await scan(page, "balances");
    await page
      .getByRole("button", { name: lang === "en" ? "Mark paid" : "পরিশোধ হয়েছে" })
      .first()
      .click();
    await scan(page, "payment dialog");
    await page.keyboard.press("Escape");
    await page.goto(`/#${room.token}/add`);
    await page
      .getByRole("button", { name: lang === "en" ? "Save expense" : "খরচ সেভ করুন" })
      .click();
    await scan(page, "add expense with errors");
    await page.goto(`/#${room.token}/history`);
    await expect(
      page.getByRole("list", { name: lang === "en" ? "Change log" : "পরিবর্তনের খাতা" }),
    ).toBeVisible();
    await scan(page, "history");
    await page.goto("/#AAAAAAAAAAAAAAAAAAAAAA");
    await scan(page, "bad link");
  });
}

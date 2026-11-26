import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { channel } from "../../playwright.config";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PEOPLE = ["Rafi", "Tanim", "Sakib", "Nayeem"] as const;
type Person = (typeof PEOPLE)[number];
const ALL = [...PEOPLE];

// [payer, amount, who shares, note]
const EXPENSES: [Person, number, Person[], string][] = [
  ["Rafi", 1000, ALL, "Rice"],
  ["Tanim", 450, ALL, "Eggs"],
  ["Sakib", 100, ["Rafi", "Tanim", "Sakib"], "Tea"],
  ["Nayeem", 250, ALL, "Gas bill"],
  ["Rafi", 75, ["Tanim", "Nayeem"], "Bread"],
  ["Tanim", 1200, ALL, "Wi-Fi"],
  ["Sakib", 333, ["Sakib", "Nayeem"], "Snacks"],
  ["Nayeem", 90, ["Rafi"], "Medicine"],
  ["Rafi", 501, ALL, "Cook"],
  ["Tanim", 60, ["Tanim", "Sakib", "Nayeem"], "Soap"],
];

// Precomputed with src/lib/split.ts and checked by hand for Rafi (paid 1576, shares 976).
const BALANCES: Record<Person, string> = {
  Rafi: "+৳600",
  Tanim: "+৳768",
  Sakib: "−৳636",
  Nayeem: "−৳732",
};

async function balanceOf(page: Page, name: Person) {
  // Rows read "Rafi (you)" for this phone's member, so match the name at the start.
  const row = page
    .getByRole("list", { name: "Who owes what" })
    .getByRole("listitem")
    .filter({ hasText: new RegExp(`^${name}(?![A-Za-z])`) });
  // The amount's first text node; the "gets back"/"owes" word is a child span.
  return row.locator(".amount").evaluate((el) => el.firstChild?.textContent ?? "");
}

test("a room of four: add, balance, settle, delete and undo", async ({ page }) => {
  await page.goto("/");

  // Create the room.
  await page.getByLabel("Room name").fill("Room 4B");
  for (const [i, name] of PEOPLE.entries()) await page.getByLabel(`Person ${i + 1}`).fill(name);
  await page.getByRole("button", { name: "Create room" }).click();
  await expect(
    page.getByRole("heading", { name: "Share this link with your roommates" }),
  ).toBeVisible();
  const link = await page.getByLabel("Room link").inputValue();
  expect(link).toMatch(/^http:\/\/127\.0\.0\.1:8798\/#[A-Za-z0-9_-]{22}$/);
  await page.getByRole("link", { name: "Open the room" }).click();
  await page.getByRole("button", { name: "Rafi" }).click();
  await expect(page.getByText("I am Rafi")).toBeVisible();

  // Add 10 expenses with different payers and sharers.
  for (const [payer, amount, sharers, note] of EXPENSES) {
    await page.getByRole("link", { name: "Add expense" }).click();
    await page.getByLabel("Amount (৳)").fill(String(amount));
    await page.getByLabel("What for").fill(note);
    await page.getByLabel("Paid by").selectOption({ label: payer });
    for (const p of PEOPLE) {
      const box = page.getByRole("checkbox", { name: p, exact: true });
      if (sharers.includes(p)) await box.check();
      else await box.uncheck();
    }
    await page.getByRole("button", { name: "Save expense" }).click();
    await expect(page.getByRole("heading", { name: "Who owes what" })).toBeVisible();
  }

  // After a save the page shows the previous numbers until its refetch lands, so poll.
  for (const p of PEOPLE)
    await expect.poll(() => balanceOf(page, p), { message: p }).toBe(BALANCES[p]);
  await page.screenshot({ path: "docs/screenshots/balances-360.png" });

  // Record the biggest suggested transfer: Nayeem pays Tanim ৳732.
  const transfer = page.getByRole("listitem").filter({ hasText: "Nayeem pays Tanim" });
  await expect(transfer).toContainText("৳732");
  await transfer.getByRole("button", { name: "Mark paid" }).click();
  const dialog = page.getByRole("dialog", { name: "Record a payment" });
  await expect(dialog.getByLabel("Amount (৳)")).toHaveValue("732");
  await dialog.getByRole("radio", { name: "Cash" }).check();
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => balanceOf(page, "Nayeem")).toBe("৳0");
  await expect.poll(() => balanceOf(page, "Tanim")).toBe("+৳36");

  // Delete the ৳1,000 rice and undo it.
  await page.getByRole("link", { name: "History" }).click();
  const expenses = page.getByRole("list", { name: "Expenses" }).getByRole("listitem");
  await expect(expenses).toHaveCount(10);
  await expenses.filter({ hasText: "Rice" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Expense deleted.")).toBeVisible();
  await expect(expenses).toHaveCount(9);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Restored.")).toBeVisible();
  await expect(expenses).toHaveCount(10);
  await expect(page.getByRole("list", { name: "Change log" })).toContainText("Rafi deleted: Rice");

  await page.getByRole("link", { name: "Balances" }).click();
  await expect.poll(() => balanceOf(page, "Rafi")).toBe("+৳600");
});

test("keyboard only: create a room and add an expense", async ({ page }) => {
  // Only Tab, typing and Enter. Each count below is the tab order on that screen.
  const tab = async (n: number) => {
    for (let k = 0; k < n; k++) await page.keyboard.press("Tab");
  };
  const focusRing = () =>
    page.evaluate(() => getComputedStyle(document.activeElement as Element).boxShadow);

  // Before pressing Tab on a new screen, wait until it has rendered and its heading holds focus;
  // a Tab pressed earlier lands wherever the old screen left focus (seen as a flake on CI).
  const onScreen = (name: string) => expect(page.getByRole("heading", { name })).toBeFocused();

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Start a room" })).toBeVisible();
  await tab(3); // brand, language, room name
  await page.keyboard.type("Keys");
  expect(await focusRing()).not.toBe("none");
  await tab(1); // person 1
  await page.keyboard.type("Ana");
  await tab(2); // its remove button, person 2
  await page.keyboard.type("Bo");
  await page.keyboard.press("Enter"); // submit from a text field
  await onScreen("Share this link with your roommates");
  await tab(3); // from the heading: link, Copy link, Open the room
  await expect(page.getByRole("link", { name: "Open the room" })).toBeFocused();
  await page.keyboard.press("Enter");
  await onScreen("Who are you on this phone?");
  await tab(1); // from the heading: Ana
  await expect(page.getByRole("button", { name: "Ana" })).toBeFocused();
  await page.keyboard.press("Enter");

  await onScreen("Who owes what");
  await tab(1); // from the heading: "Add the first one"
  await expect(page.getByRole("link", { name: "Add the first one" })).toBeFocused();
  await page.keyboard.press("Enter");
  await onScreen("Add an expense");
  await tab(1); // from the heading: amount
  await expect(page.getByLabel("Amount (৳)")).toBeFocused();
  await page.keyboard.type("80");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Settle up" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Bo pays Ana" })).toContainText("৳40");
});

test("a bad room link says so", async ({ page }) => {
  await page.goto("/#AAAAAAAAAAAAAAAAAAAAAA");
  await expect(page.getByText("This room link doesn't work.", { exact: false })).toBeVisible();
});

test("the page is installable as a home-screen app", async () => {
  // Installs are never offered in incognito, which is Playwright's default, so use a real profile.
  const profile = mkdtempSync(join(tmpdir(), "room-split-pwa-"));
  const context = await chromium.launchPersistentContext(profile, { channel });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:8798/");
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors).toEqual([]);
    const manifest = await (await page.request.get("/manifest.webmanifest")).json();
    expect(manifest.display).toBe("standalone");
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
});

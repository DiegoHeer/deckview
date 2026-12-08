import { expect, type Page, test } from "@playwright/test";
import { ADMIN, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

let page: Page;
let deckId: string;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await signIn(page, ADMIN);
  const res = await page.request.post("/api/decks", {
    multipart: {
      file: {
        name: "Polish deck.html",
        mimeType: "text/html",
        buffer: Buffer.from("<!doctype html><h1>Polish deck</h1>"),
      },
    },
  });
  expect(res.ok()).toBe(true);
  deckId = (await res.json()).deckId;
});

test("tooltips show on hover and focus, with the key", async () => {
  await page.goto(`/decks/${deckId}`);
  const tip = page.getByRole("tooltip");
  await page.getByRole("button", { name: "Full screen" }).hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(
    "Full screen. Controls hide when you stop moving",
  );
  await expect(tip.locator("kbd")).toHaveText("F");
  const box = await tip.boundingBox();
  const view = page.viewportSize();
  expect(box && view).toBeTruthy();
  if (box && view) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height);
  }

  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search decks" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Upload deck" })).toBeFocused();
  await expect(tip).toBeVisible({ timeout: 200 });
  await expect(tip).toContainText("Add a deck");
});

test("a tooltip shows in a dialog and goes when the dialog closes", async () => {
  await page.goto(`/decks/${deckId}`);
  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Close" }).hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toBeVisible();
  await expect(tip.locator("kbd")).toHaveText("Esc");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(tip).toBeHidden();
});

test("no element keeps a native title tooltip", async () => {
  await page.goto(`/decks/${deckId}`);
  await expect(
    page.locator("button[title], a[title], [role=button][title]"),
  ).toHaveCount(0);
});

import { expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const cards = (page: Page) => page.getByRole("article");
const card = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true });

test.beforeEach(async ({ page }) => {
  await openAs(page, ADMIN);
});

test("the decks from the API show as cards", async ({ page }) => {
  await expect(card(page, "KVE pitch")).toContainText("v2");
  await expect(card(page, "big")).toContainText("v1");
  await expect(
    page.getByRole("tab", { name: /Private and shared by me/ }),
  ).toContainText("2");
});

test("Upload deck adds a new card", async ({ page }) => {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload deck" }).click();
  await (await chooser).setFiles({
    name: "Hiring plan.html",
    mimeType: "text/html",
    buffer: Buffer.from("<h1>Hiring plan</h1>"),
  });
  await expect(page.getByRole("status")).toHaveText("“Hiring plan” uploaded");
  await expect(card(page, "Hiring plan")).toContainText("v1");
});

test("a file dragged over a card is named in the drop message", async ({
  page,
}) => {
  const dataTransfer = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(
      new File(["<h1>v2</h1>"], "hiring.html", { type: "text/html" }),
    );
    return dt;
  });
  const target = card(page, "Hiring plan");
  const message = page.getByText("Drop on “Hiring plan” to add v2");
  // Before hydration the events are lost; a browser keeps firing dragover, so repeat it.
  await expect(async () => {
    await target.dispatchEvent("dragenter", { dataTransfer });
    await target.dispatchEvent("dragover", { dataTransfer });
    await expect(message).toBeVisible({ timeout: 500 });
  }).toPass();
});

test("a file dropped on a card becomes its next version", async ({ page }) => {
  const dataTransfer = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(
      new File(["<h1>Hiring plan v2</h1>"], "hiring.html", {
        type: "text/html",
      }),
    );
    return dt;
  });
  await card(page, "Hiring plan").dispatchEvent("drop", { dataTransfer });
  await expect(page.getByRole("status")).toHaveText(
    "v2 of “Hiring plan” uploaded",
  );
  await expect(card(page, "Hiring plan")).toContainText("v2");
});

test("a file over 25 MB is stopped in the browser", async ({ page }) => {
  await expect(cards(page)).toHaveCount(3);
  await page.getByLabel("Choose a deck file").setInputFiles({
    name: "huge.html",
    mimeType: "text/html",
    buffer: Buffer.alloc(31_457_280, "a"),
  });
  await expect(page.getByRole("status")).toHaveText(
    "huge.html is 30 MB. The limit is 25 MB.",
  );
  await expect(cards(page)).toHaveCount(3);
});

test("search filters the cards by title", async ({ page }) => {
  const search = page.getByRole("searchbox", { name: "Search decks" });
  await search.fill("hiring");
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, "Hiring plan")).toBeVisible();
  await search.fill("zzz");
  await expect(page.getByText("No decks match “zzz”")).toBeVisible();
});

test("search from another page goes to the workspace on Enter", async ({
  page,
}) => {
  await page.goto("/settings/users");
  const search = page.getByRole("searchbox", { name: "Search decks" });
  await search.fill("hiring");
  await expect(page).toHaveURL(/\/settings\/users$/);
  await search.press("Enter");
  await expect(page).toHaveURL(/\/\?q=hiring$/);
  await expect(cards(page)).toHaveCount(1);
});

test("cards show the time in the browser's time zone", async ({ page }) => {
  await expect(card(page, "KVE pitch")).toContainText(
    /just now|today \d\d:\d\d/,
  );
});

test("a file dropped off the workspace is not opened", async ({ page }) => {
  await page.goto("/settings/users");
  const dropFile = () =>
    page.evaluate(() => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(["x"], "x.html", { type: "text/html" }));
      const drop = new DragEvent("drop", {
        dataTransfer,
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(drop);
      return drop.defaultPrevented;
    });
  // The listener is attached after hydration; poll instead of racing it.
  await expect.poll(dropFile).toBe(true);
  await expect(page).toHaveURL(/\/settings\/users$/);
});

test("Name sorts the cards A to Z", async ({ page }) => {
  await page.getByRole("button", { name: "Name", exact: true }).click();
  await expect(cards(page).first()).toHaveAccessibleName("big");
  await expect(cards(page).nth(1)).toHaveAccessibleName("Hiring plan");
});

test("Shared with me is empty for now", async ({ page }) => {
  await page.getByRole("tab", { name: /Shared with me/ }).click();
  await expect(
    page.getByText("When someone shares a deck with you, it shows up here."),
  ).toBeVisible();
});

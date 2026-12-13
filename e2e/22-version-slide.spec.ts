import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

// A hash deck: section ids 1..count, one shown at a time, arrow keys move.
function hashDeck(label: string, count: number) {
  const sections = Array.from(
    { length: count },
    (_, i) =>
      `<section id="${i + 1}"><h1>${label} slide ${i + 1}</h1></section>`,
  ).join("");
  return Buffer.from(`<!doctype html><html><head><title>${label}</title>
<style>section{display:none}section.on{display:block}</style></head><body>
<main>${sections}</main>
<script>
  const all = [...document.querySelectorAll("section")];
  const at = () => Math.max(1, Math.min(all.length, Number(location.hash.slice(1)) || 1));
  const show = () => all.forEach((s, i) => s.classList.toggle("on", i + 1 === at()));
  addEventListener("hashchange", show);
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" && at() < all.length) location.hash = "#" + (at() + 1);
    if (e.key === "ArrowLeft" && at() > 1) location.hash = "#" + (at() - 1);
  });
  show();
</script></body></html>`);
}

const pdf = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));
const LINK = "keep-slide-e2e";

let api: APIRequestContext;
let page: Page;

async function upload(
  name: string,
  buffer: Buffer,
  mimeType: string,
  id?: string,
) {
  const path = id ? `/api/decks/${id}/versions` : "/api/decks";
  const res = await api.post(path, {
    multipart: { file: { name, mimeType, buffer } },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

const html = (title: string, count: number, id?: string) =>
  upload(`${title}.html`, hashDeck(title, count), "text/html", id);

async function switchTo(on: Page, from: number, to: number) {
  await on.getByRole("button", { name: `v${from}, switch version` }).click();
  await on.getByRole("menuitem", { name: new RegExp(`^v${to}`) }).click();
  await expect(
    on.getByRole("button", { name: `v${to}, switch version` }),
  ).toBeVisible();
}

const stageOf = (on: Page) => on.locator(".stage");
const press = async (on: Page, times: number) => {
  for (let i = 0; i < times; i++) {
    await on.locator("body").press("ArrowRight");
  }
};

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
});

test.afterAll(async () => {
  await page.close();
});

test("keeps the slide when switching versions", async () => {
  const id = await html("Keep slide", 5);
  await html("Keep slide", 5, id);
  await page.goto(`/decks/${id}`);
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-1");
  await press(page, 3);
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-4");

  await switchTo(page, 2, 1);
  await expect(page).toHaveURL(new RegExp(`/decks/${id}\\?v=1&slide=4$`));
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-4");
  await expect(page.locator(".vcount")).toHaveText("4 / 5");
});

test("Make current keeps the slide", async () => {
  const id = await html("Restore slide", 5);
  await html("Restore slide", 5, id);
  await page.goto(`/decks/${id}?v=1&slide=4`);
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-4");

  await page.getByRole("button", { name: "Make current" }).click();
  await expect(page).toHaveURL(new RegExp(`/decks/${id}\\?slide=4$`));
  await expect(
    page.getByRole("button", { name: "v3, switch version" }),
  ).toBeVisible();
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-4");
});

test("Back to the newest version keeps the slide", async () => {
  const id = await html("Back slide", 5);
  await html("Back slide", 5, id);
  await page.goto(`/decks/${id}?v=1&slide=3`);
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-3");

  await page.getByRole("button", { name: "Back to v2" }).click();
  await expect(page).toHaveURL(new RegExp(`/decks/${id}\\?slide=3$`));
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-3");
});

test("fewer slides lands on the last one", async () => {
  const id = await html("Shrinks", 5);
  await html("Shrinks", 3, id);
  await page.goto(`/decks/${id}?v=1`);
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-1");
  await press(page, 4);
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-5");

  await page.getByRole("button", { name: "v1, switch version" }).click();
  await page.getByRole("menuitem", { name: /^v2/ }).click();
  await expect(stageOf(page)).toHaveAttribute("data-slide-key", "slide-3");
  await expect(page.locator(".vcount")).toHaveText("3 / 3");
});

test("paged decks keep the page too", async () => {
  const id = await upload("Paged.pdf", pdf, "application/pdf");
  await upload("Paged.pdf", pdf, "application/pdf", id);
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".vcount")).toHaveText("1 / 2");
  await press(page, 1);
  await expect(page.locator(".vcount")).toHaveText("2 / 2");

  await switchTo(page, 2, 1);
  await expect(page.locator(".vcount")).toHaveText("2 / 2");
});

test("public link keeps the slide", async ({ browser }) => {
  const title = "Public keep";
  const id = await html(title, 5);
  await html(title, 5, id);

  await page.goto("/");
  await page
    .getByRole("article", { name: title, exact: true })
    .getByRole("button", { name: "Share" })
    .click();
  const dialog = page.getByRole("dialog", { name: `Share “${title}”` });
  await dialog.getByRole("tab", { name: "Public link" }).click();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(LINK);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${LINK}$`),
  );
  const older = dialog.getByRole("switch", { name: /Allow older versions/ });
  await older.click();
  await expect(older).toHaveAttribute("aria-checked", "true");

  const visitor = await (await browser.newContext()).newPage();
  try {
    await visitor.goto(`/s/${LINK}`);
    await expect(stageOf(visitor)).toHaveAttribute("data-slide-key", "slide-1");
    await press(visitor, 3);
    await expect(stageOf(visitor)).toHaveAttribute("data-slide-key", "slide-4");

    await switchTo(visitor, 2, 1);
    await expect(stageOf(visitor)).toHaveAttribute("data-slide-key", "slide-4");
  } finally {
    await visitor.close();
  }
});

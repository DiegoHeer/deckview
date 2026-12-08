import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { ADMIN, openAs } from "./helpers";
import { buildPptx } from "./pptx-fixture";

test.describe.configure({ mode: "serial" });

const slidesPdf = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));

let api: APIRequestContext;
let page: Page;

async function upload(name: string, buffer: Buffer, id?: string) {
  const path = id ? `/api/decks/${id}/versions` : "/api/decks";
  const res = await api.post(path, {
    multipart: {
      file: { name, mimeType: "application/octet-stream", buffer },
    },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

const counter = () => page.locator(".vcount");

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
});

test("a pdf deck shows its slides", async () => {
  const id = await upload("Handout.pdf", slidesPdf);
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await expect(counter()).toHaveText("1 / 2");
  await expect(page.locator(".stage")).toHaveAttribute(
    "data-pdf",
    /\/deck\.pdf$/,
  );
  await page.locator("body").press("ArrowRight");
  await expect(counter()).toHaveText("2 / 2");
});

test("a pdf version of a pptx deck shows its slides", async () => {
  const id = await upload("Pitch.pptx", buildPptx(["One", "Two", "Three"]));
  await upload("Pitch.pdf", slidesPdf, id);
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await expect(counter()).toHaveText("1 / 2");
  await page.goto(`/decks/${id}?v=1`);
  await expect(counter()).toHaveText("1 / 3");
});

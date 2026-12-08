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

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "e2e/fixtures", name));

let api: APIRequestContext;
let page: Page;

async function upload(name: string, buffer: Buffer, mimeType: string) {
  const res = await api.post("/api/decks", {
    multipart: { file: { name, mimeType, buffer } },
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

test.afterAll(async () => {
  await page.close();
});

test("a broken slide shows its own note, and the note leaves with it", async () => {
  const id = await upload(
    "Broken.pdf",
    fixture("broken-page.pdf"),
    "application/pdf",
  );
  await page.goto(`/decks/${id}`);
  const stage = page.locator(".stage");
  const note = page.locator(".stage-note");
  await expect(stage).toHaveAttribute("data-drawn", "0");
  // Drawing page 2 ahead fails too, but that must not touch slide 1.
  await expect(note).toHaveCount(0);

  await page.locator("body").press("ArrowRight");
  await expect(counter()).toHaveText("2 / 2");
  await expect(note).toHaveText("This slide could not be shown.");

  await page.locator("body").press("ArrowLeft");
  await expect(counter()).toHaveText("1 / 2");
  await expect(note).toHaveCount(0);
  await expect(stage).toHaveAttribute("data-drawn", "0");

  await page.locator("body").press("ArrowRight");
  await expect(note).toHaveText("This slide could not be shown.");
});

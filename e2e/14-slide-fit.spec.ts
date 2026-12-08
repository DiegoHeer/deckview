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

const mixedPdf = readFileSync(join(process.cwd(), "e2e/fixtures/mixed.pdf"));

let api: APIRequestContext;
let page: Page;
let mixedId: string;

async function upload(name: string, buffer: Buffer, mimeType: string) {
  const res = await api.post("/api/decks", {
    multipart: { file: { name, mimeType, buffer } },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

async function box(selector: string) {
  const found = await page.locator(selector).boundingBox();
  if (!found) throw new Error(`${selector} has no box`);
  return found;
}

async function stageRatio() {
  const { width, height } = await box(".stage");
  return width / height;
}

async function expectCanvasFillsStage() {
  await expect
    .poll(async () => {
      const [stage, canvas] = await Promise.all([
        box(".stage"),
        box(".stage canvas"),
      ]);
      return Math.max(
        Math.abs(stage.width - canvas.width),
        Math.abs(stage.height - canvas.height),
      );
    })
    .toBeLessThanOrEqual(2);
}

const counter = () => page.locator(".vcount");

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
});

test("a 4:3 deck gets a 4:3 box", async () => {
  const id = await upload(
    "Square.pptx",
    buildPptx(["A", "B"], { ratio: "4:3" }),
    "application/octet-stream",
  );
  await page.goto(`/decks/${id}`);
  await expect(counter()).toHaveText("1 / 2");
  await expect.poll(stageRatio).toBeCloseTo(4 / 3, 1);
  expect(Math.abs((await stageRatio()) - 4 / 3)).toBeLessThan(0.02);
  await expectCanvasFillsStage();
});

test("a portrait page gets a portrait box", async () => {
  mixedId = await upload("Mixed.pdf", mixedPdf, "application/pdf");
  await page.goto(`/decks/${mixedId}`);
  await expect(counter()).toHaveText("1 / 2");
  await expect.poll(stageRatio).toBeCloseTo(800 / 450, 1);
  await page.locator("body").press("ArrowRight");
  await expect(counter()).toHaveText("2 / 2");
  await expect.poll(stageRatio).toBeCloseTo(450 / 800, 1);
  expect(Math.abs((await stageRatio()) - 450 / 800)).toBeLessThan(0.02);
  await expectCanvasFillsStage();
});

test("on a phone the portrait page fits the screen", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  try {
    await page.goto(`/decks/${mixedId}`);
    await expect(counter()).toHaveText("1 / 2");
    await page.locator("body").press("ArrowRight");
    await expect(counter()).toHaveText("2 / 2");
    await expect.poll(stageRatio).toBeCloseTo(450 / 800, 1);
    const stage = await box(".stage");
    expect(stage.y + stage.height).toBeLessThanOrEqual(844);
    expect(stage.width).toBeLessThanOrEqual(390);
  } finally {
    await page.setViewportSize({ width: 1280, height: 720 });
  }
});

test("an html deck keeps the 16:9 box", async () => {
  const id = await upload(
    "Plain.html",
    Buffer.from("<!doctype html><title>Plain</title><h1>Plain</h1>"),
    "text/html",
  );
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage iframe")).toBeVisible();
  expect(Math.abs((await stageRatio()) - 16 / 9)).toBeLessThan(0.02);
});

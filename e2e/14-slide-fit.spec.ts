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

test("a shape change never shows a stretched slide", async () => {
  await page.goto(`/decks/${mixedId}`);
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "0");
  await page.evaluate(() => {
    const w = window as unknown as { stretched: number; watching: boolean };
    w.stretched = 0;
    w.watching = true;
    const tick = () => {
      const shown = document.querySelector<HTMLCanvasElement>(".stage canvas");
      if (!w.watching || !shown) return;
      // With object-fit: contain the picture keeps its own shape; otherwise it takes the box's.
      const box = shown.getBoundingClientRect();
      const fit = getComputedStyle(shown).objectFit;
      const drawnShape =
        fit === "contain" ? shown.width / shown.height : box.width / box.height;
      if (Math.abs(drawnShape / (shown.width / shown.height) - 1) > 0.02) {
        w.stretched += 1;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator("body").press("ArrowRight");
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "1");
  await page.waitForTimeout(300);
  const stretched = await page.evaluate(() => {
    const w = window as unknown as { stretched: number; watching: boolean };
    w.watching = false;
    return w.stretched;
  });
  expect(stretched).toBe(0);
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

test("on a phone an old version keeps the portrait page above the footer", async () => {
  const res = await api.post(`/api/decks/${mixedId}/versions`, {
    multipart: {
      file: {
        name: "Mixed.pdf",
        mimeType: "application/pdf",
        buffer: mixedPdf,
      },
    },
  });
  expect(res.ok()).toBe(true);
  await page.setViewportSize({ width: 320, height: 568 });
  try {
    await page.goto(`/decks/${mixedId}?v=1`);
    await expect(page.locator(".vbanner")).toBeVisible();
    await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "0");
    await page.locator("body").press("ArrowRight");
    await expect(counter()).toHaveText("2 / 2");
    await expect.poll(stageRatio).toBeCloseTo(450 / 800, 1);
    const [stage, footer] = await Promise.all([box(".stage"), box(".vfoot")]);
    expect(stage.y + stage.height).toBeLessThanOrEqual(footer.y);
    expect(footer.y + footer.height).toBeLessThanOrEqual(568);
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

let fiveId: string;

// Counts the animation frames in which the visible slide is one flat colour:
// a wiped canvas (black or clear) or a page pdf.js has filled but not drawn yet.
async function watchForBlankFrames() {
  await page.evaluate(() => {
    const w = window as unknown as { blank: number; frames: number };
    w.blank = 0;
    w.frames = 0;
    const small = document.createElement("canvas");
    small.width = 64;
    small.height = 48;
    const ctx = small.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      const shown = document.querySelector<HTMLCanvasElement>(".stage canvas");
      if (!ctx || !shown || w.frames < 0) return;
      ctx.clearRect(0, 0, 64, 48);
      if (shown.width > 0) ctx.drawImage(shown, 0, 0, 64, 48);
      const { data } = ctx.getImageData(0, 0, 64, 48);
      let low = 255;
      let high = 0;
      for (let i = 0; i < data.length; i += 4) {
        const light =
          ((data[i] + data[i + 1] + data[i + 2]) / 3) * (data[i + 3] / 255);
        low = Math.min(low, light);
        high = Math.max(high, light);
      }
      w.frames += 1;
      if (high - low < 40) w.blank += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function stopWatching() {
  return page.evaluate(() => {
    const w = window as unknown as { blank: number; frames: number };
    const result = { blank: w.blank, frames: w.frames };
    w.frames = -1;
    return result;
  });
}

test("a slide change never shows a blank canvas", async () => {
  fiveId = await upload(
    "Five.pptx",
    buildPptx(
      ["Slide one", "Slide two", "Slide three", "Slide four", "Slide five"],
      {
        ratio: "4:3",
      },
    ),
    "application/octet-stream",
  );
  await page.goto(`/decks/${fiveId}`);
  await expect(counter()).toHaveText("1 / 5");
  await expect(page.locator(".loadscr")).toHaveCount(0);
  await page.waitForTimeout(800);
  await watchForBlankFrames();
  for (const shown of ["2 / 5", "3 / 5"]) {
    await page.locator("body").press("ArrowRight");
    await expect(counter()).toHaveText(shown);
    await page.waitForTimeout(800);
  }
  const { blank, frames } = await stopWatching();
  expect(frames).toBeGreaterThan(10);
  expect(blank).toBe(0);
});

test("fast key presses end on the last slide", async () => {
  await page.goto(`/decks/${fiveId}`);
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "0");
  const body = page.locator("body");
  await body.press("ArrowRight");
  await body.press("ArrowRight");
  await body.press("ArrowRight");
  await expect(counter()).toHaveText("4 / 5");
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "3");
  await page.waitForTimeout(500);
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "3");
});

test("full screen keeps the canvas fitted", async () => {
  await page.goto(`/decks/${fiveId}`);
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "0");
  await page.locator("body").press("f");
  await expect(page.locator(".vroot.fs")).toHaveCount(1);
  await page.locator("body").press("ArrowRight");
  await expect(page.locator(".stage")).toHaveAttribute("data-drawn", "1");
  await expectCanvasFillsStage();
  await page.locator("body").press("Escape");
});

// A box that is not a whole number of pixels wide must not show a white edge.
// Own page: after real full screen the window cannot be resized back.
test("the slide covers its box with no edge, also in full screen", async ({
  browser,
}) => {
  const wide = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  try {
    await openAs(wide, ADMIN, `/decks/${fiveId}`);
    const gap = () =>
      wide.evaluate(() => {
        const stage = document.querySelector(".stage")?.getBoundingClientRect();
        const canvas = document
          .querySelector(".stage canvas")
          ?.getBoundingClientRect();
        if (!stage || !canvas) return Number.POSITIVE_INFINITY;
        return Math.max(
          Math.abs(stage.width - canvas.width),
          Math.abs(stage.height - canvas.height),
        );
      });
    await expect(wide.locator(".stage")).toHaveAttribute("data-drawn", "0");
    await expect.poll(gap).toBeLessThan(0.1);
    await wide.locator("body").press("f");
    await expect(wide.locator(".vroot.fs")).toHaveCount(1);
    await expect.poll(gap).toBeLessThan(0.1);
  } finally {
    await wide.close();
  }
});

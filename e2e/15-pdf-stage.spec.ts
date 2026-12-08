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

// Own page: the density change must not leak into other tests.
test("a pixel density change redraws the slide sharp", async ({ browser }) => {
  const mixedId = await upload(
    "Mixed.pdf",
    fixture("mixed.pdf"),
    "application/pdf",
  );
  const sharp = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  try {
    // Headless Chromium changes devicePixelRatio under emulation but fires no
    // media query "change"; a real screen change does. Keep the lists to fire it.
    await sharp.addInitScript(() => {
      const lists: MediaQueryList[] = [];
      const original = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        const list = original(query);
        if (query.includes("resolution")) lists.push(list);
        return list;
      };
      (
        window as unknown as { resolutionLists: MediaQueryList[] }
      ).resolutionLists = lists;
    });
    const cdp = await sharp.context().newCDPSession(sharp);
    const density = async (scale: number) => {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 1280,
        height: 800,
        deviceScaleFactor: scale,
        mobile: false,
      });
      await sharp.evaluate(() => {
        const w = window as unknown as { resolutionLists?: MediaQueryList[] };
        for (const list of w.resolutionLists ?? []) {
          if (!list.matches) list.dispatchEvent(new Event("change"));
        }
      });
    };
    const stage = sharp.locator(".stage");
    const pixels = () =>
      sharp
        .locator(".stage canvas")
        .evaluate((c: HTMLCanvasElement) => c.width);

    await density(1);
    await openAs(sharp, ADMIN, `/decks/${mixedId}`);
    await expect(stage).toHaveAttribute("data-drawn", "0");
    const before = await pixels();
    expect(before).toBeGreaterThan(0);

    await density(2);
    await expect.poll(pixels).toBeGreaterThanOrEqual(before * 2 - 2);

    // The next slide must be drawn again, not taken from the 1x copy drawn ahead.
    await sharp.locator("body").press("ArrowRight");
    await expect(stage).toHaveAttribute("data-drawn", "1");
    const box = await stage.boundingBox();
    if (!box) throw new Error(".stage has no box");
    await expect
      .poll(pixels)
      .toBeGreaterThanOrEqual(Math.floor(box.width * 2) - 2);
  } finally {
    await sharp.close();
  }
});

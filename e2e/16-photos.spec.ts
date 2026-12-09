import { crc32, deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { zipSync } from "fflate";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const PICTURE_TIMEOUT = 20_000;

let page: Page;

// A 16 × 9 PNG in one colour, so each slide is a different picture.
function solidPng(r: number, g: number, b: number): Buffer {
  const width = 16;
  const height = 9;
  const row = Buffer.from([0, ...Array(width).fill([r, g, b]).flat()]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array(height).fill(row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const RED = solidPng(220, 40, 40);
const GREEN = solidPng(40, 180, 60);
const BLUE = solidPng(40, 80, 220);

const card = (title: string) =>
  page.getByRole("article", { name: title, exact: true });
const slide = () => page.locator(".stage img");

async function openCard(title: string) {
  const href = await card(title)
    .locator('a[href^="/decks/"]')
    .first()
    .getAttribute("href");
  await page.goto(href ?? "");
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
});

test.afterAll(async () => {
  await page.close();
});

test("a zip of pictures opens as slides", async () => {
  const zip = zipSync({
    "export/Slide10.png": BLUE,
    "export/Slide2.png": GREEN,
    "export/Slide1.png": RED,
  });
  const res = await page.request.post("/api/decks", {
    multipart: {
      file: {
        name: "Photo deck.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zip),
      },
    },
  });
  expect(res.status()).toBe(201);
  const { deckId } = await res.json();

  await page.goto(`/decks/${deckId}`);
  await expect(slide()).toHaveAttribute("alt", "Photo deck, slide 1 of 3");
  await expect(page.locator(".vcount")).toHaveText("1 / 3");
  const first = await page.request.get(
    (await slide().getAttribute("src")) ?? "",
  );
  expect(first.headers()["content-type"]).toBe("image/png");
  expect(Buffer.from(await first.body())).toEqual(RED);

  await page.locator("body").press("ArrowRight");
  await expect(slide()).toHaveAttribute("alt", "Photo deck, slide 2 of 3");
  await expect(page.locator(".vcount")).toHaveText("2 / 3");

  await page.goto("/");
  await expect(card("Photo deck").locator("img")).toBeVisible({
    timeout: PICTURE_TIMEOUT,
  });
});

test("pictures picked together make one deck", async () => {
  await page.goto("/");
  await page.getByLabel("Choose a deck file").setInputFiles([
    { name: "Trip 2.png", mimeType: "image/png", buffer: GREEN },
    { name: "Trip 1.png", mimeType: "image/png", buffer: RED },
    { name: "Trip 10.png", mimeType: "image/png", buffer: BLUE },
  ]);
  await expect(page.getByRole("status")).toHaveText(
    "3 pictures → 1 deck: “Trip”",
  );
  await expect(card("Trip")).toHaveCount(1);
  await expect(card("Trip")).toContainText("PHOTOS");

  await openCard("Trip");
  await expect(slide()).toHaveAttribute("alt", "Trip, slide 1 of 3");
  await page.locator("body").press("ArrowRight");
  await page.locator("body").press("ArrowRight");
  await expect(slide()).toHaveAttribute("alt", "Trip, slide 3 of 3");
  const last = await page.request.get(
    (await slide().getAttribute("src")) ?? "",
  );
  expect(Buffer.from(await last.body())).toEqual(BLUE);
});

test("the drop area explains pictures", async () => {
  await page.goto("/");
  const dataTransfer = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["x"], "a.png", { type: "image/png" }));
    return dt;
  });
  const message = page.getByText("Pictures dropped together become one deck");
  // Before hydration the events are lost; a browser keeps firing dragover, so repeat it.
  await expect(async () => {
    await page.locator("body").dispatchEvent("dragenter", { dataTransfer });
    await page.locator("body").dispatchEvent("dragover", { dataTransfer });
    await expect(message).toBeVisible({ timeout: 500 });
  }).toPass();
});

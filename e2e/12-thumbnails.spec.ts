import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";
import { buildPptx } from "./pptx-fixture";

test.describe.configure({ mode: "serial" });

const PICTURE_TIMEOUT = 20_000;

let page: Page;

const card = (title: string) =>
  page.getByRole("article", { name: title, exact: true });
const picture = (title: string) => card(title).locator("img");

async function expectServedPicture(title: string) {
  await expect(picture(title)).toBeVisible({ timeout: PICTURE_TIMEOUT });
  const src = await picture(title).getAttribute("src");
  const res = await page.request.get(src ?? "");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^image\/(webp|png)/);
}

async function upload(name: string, buffer: Buffer, mimeType: string) {
  const res = await page.request.post("/api/decks", {
    multipart: { file: { name, mimeType, buffer } },
  });
  expect(res.ok()).toBe(true);
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  await upload("Thumbs.pptx", buildPptx(["Cover"]), "application/octet-stream");
  await upload(
    "Square.pptx",
    buildPptx(["Cover"], { ratio: "4:3" }),
    "application/octet-stream",
  );
  await upload("Plain page.html", Buffer.from("<h1>x</h1>"), "text/html");
  await upload(
    "Handout.pdf",
    readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf")),
    "application/pdf",
  );
  await page.goto("/");
});

test("a pptx card gets a picture", async () => {
  await expectServedPicture("Thumbs");
});

test("Redo thumbnail makes a new one", async () => {
  const before = await picture("Thumbs").getAttribute("src");
  await card("Thumbs").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Redo thumbnail" }).click();
  await expect
    .poll(
      async () => {
        const src = await picture("Thumbs")
          .getAttribute("src", { timeout: 1_000 })
          .catch(() => null);
        return src !== null && src !== before;
      },
      { timeout: PICTURE_TIMEOUT },
    )
    .toBe(true);
});

test("a 4:3 picture is fitted in a 16:9 box", async () => {
  await expect(picture("Square")).toBeVisible({ timeout: PICTURE_TIMEOUT });
  await expect(picture("Square")).toHaveCSS("object-fit", "contain");
  const box = await picture("Square").boundingBox();
  expect(box).not.toBeNull();
  const { width, height } = box ?? { width: 0, height: 0 };
  expect(Math.abs(height - (width * 9) / 16)).toBeLessThanOrEqual(0.5);
});

test("an html card gets a picture", async () => {
  await expectServedPicture("Plain page");
});

test("a pdf card gets a picture", async () => {
  await expectServedPicture("Handout");
});

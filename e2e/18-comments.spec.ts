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

const slidesPdf = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));
const htmlDeck = Buffer.from(
  "<!doctype html><html><head><title>Comment deck</title></head><body><h1>Comment deck</h1></body></html>",
);

let api: APIRequestContext;
let page: Page;

async function upload(name: string, buffer: Buffer, mimeType: string) {
  const res = await api.post("/api/decks", {
    multipart: { file: { name, mimeType, buffer } },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

const panel = () => page.getByRole("complementary", { name: "Comments" });
const pins = () => page.locator(".pin");
const showResolved = () => page.getByRole("switch", { name: "Show resolved" });

async function openPanel() {
  await page.locator("body").press("c");
  await expect(panel()).toBeVisible();
}

async function addCommentInTheMiddle(text: string) {
  await panel().getByRole("button", { name: "+ Add" }).click();
  await page.locator(".pins.placing").click();
  await panel().getByPlaceholder("Write a comment…").fill(text);
  await panel().getByRole("button", { name: "Post", exact: true }).click();
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openAs(page, ADMIN);
  api = page.request;
});

test.afterAll(async () => {
  await page.close();
});

test("a comment on a pdf deck gets a pin, a reply, and can be resolved", async () => {
  const id = await upload("Comments.pdf", slidesPdf, "application/pdf");
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage canvas")).toBeVisible();
  await openPanel();

  await addCommentInTheMiddle("Price too high");
  await expect(pins()).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Comment 1" })).toBeVisible();
  await expect(panel().getByText("Price too high")).toBeVisible();

  await panel().getByRole("button", { name: "Reply", exact: true }).click();
  await panel().getByPlaceholder("Write a reply…").fill("Agreed");
  await panel().getByRole("button", { name: "Reply", exact: true }).click();
  await expect(panel().getByText("Agreed")).toBeVisible();

  await panel().getByRole("button", { name: "Resolve" }).click();
  await expect(pins()).toHaveCount(0);

  await showResolved().click();
  await expect(pins()).toHaveCount(1);

  await page.reload();
  await expect(page.locator(".stage canvas")).toBeVisible();
  await expect(panel()).toBeHidden();
  await openPanel();
  await expect(showResolved()).toHaveAttribute("aria-checked", "false");
  await expect(pins()).toHaveCount(0);
  await showResolved().click();
  await expect(pins()).toHaveCount(1);
  await expect(panel().getByText("Price too high")).toBeVisible();
  await expect(panel().getByText("Agreed")).toBeVisible();
});

test("an html deck takes a comment on its layer, and shows no pins with the panel closed", async () => {
  const id = await upload("Comments.html", htmlDeck, "text/html");
  await page.goto(`/decks/${id}`);
  await expect(page.locator(".stage iframe")).toBeVisible();
  await expect(page.locator(".loadscr")).toBeHidden();
  await openPanel();

  await addCommentInTheMiddle("Price too high");
  await expect(pins()).toHaveCount(1);
  await expect(panel().getByText("Price too high")).toBeVisible();

  await panel().getByRole("button", { name: "Close comments" }).click();
  await expect(panel()).toBeHidden();
  await expect(pins()).toHaveCount(0);
});

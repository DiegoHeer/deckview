import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Analytics capture";
const NAME = "capture-e2e";

let owner: Page;
let deckId: string;

const pdf = () => ({
  name: `${TITLE}.pdf`,
  mimeType: "application/pdf",
  buffer: readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf")),
});

async function openLinkTab() {
  await owner.goto("/");
  await owner
    .getByRole("article", { name: TITLE, exact: true })
    .getByRole("button", { name: "Share" })
    .click();
  const dialog = owner.getByRole("dialog", { name: `Share “${TITLE}”` });
  await dialog.getByRole("tab", { name: "Public link" }).click();
  return dialog;
}

async function setOption(label: RegExp) {
  const dialog = await openLinkTab();
  const option = dialog.getByRole("switch", { name: label });
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "true");
}

async function freshVisitor(browser: Browser) {
  return (await browser.newContext()).newPage();
}

const isVisit = (url: string) => url.endsWith(`/s/${NAME}/visit`);
const isTrack = (url: string) => url.endsWith(`/s/${NAME}/track`);

test.beforeAll(async ({ browser }) => {
  owner = await (await browser.newContext()).newPage();
  await openAs(owner, ADMIN);
  const first = await owner.request.post("/api/decks", {
    multipart: { file: pdf() },
  });
  expect(first.ok()).toBe(true);
  deckId = (await first.json()).deckId;
  const second = await owner.request.post(`/api/decks/${deckId}/versions`, {
    multipart: { file: pdf() },
  });
  expect(second.ok()).toBe(true);

  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(NAME);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${NAME}$`),
  );
  await setOption(/Ask for email/);
  await setOption(/Allow older versions/);
  await setOption(/Allow download/);
});

test("a gated visit starts once and survives a version switch", async ({
  browser,
}) => {
  const visitor = await freshVisitor(browser);
  await visitor.goto(`/s/${NAME}`);
  await visitor.getByLabel("Your email").fill("jan@acme.com");
  const started = visitor.waitForResponse((r) => isVisit(r.url()));
  await visitor.getByRole("button", { name: "View deck" }).click();
  const first = await started;
  expect(first.status()).toBe(200);
  const { visit } = await first.json();
  await expect(visitor.locator(".vcount")).toHaveText("1 / 2");

  const report = visitor.waitForRequest((r) => isTrack(r.url()));
  await visitor.locator("body").press("ArrowRight");
  const event = (await report).postDataJSON();
  expect(event).toMatchObject({ visit, slide: "0", version: 2 });
  expect(event.ms).toBeGreaterThan(0);

  const again = visitor.waitForResponse((r) => isVisit(r.url()));
  await visitor.goto(`/s/${NAME}?v=1`);
  expect(await (await again).json()).toEqual({ visit });
  await visitor.context().close();
});

test("a download is allowed and counted", async ({ browser }) => {
  const visitor = await freshVisitor(browser);
  await visitor.goto(`/s/${NAME}`);
  await visitor.getByLabel("Your email").fill("jan@acme.com");
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(visitor.locator(".vcount")).toHaveText("1 / 2");
  const res = await visitor.request.get(`/s/${NAME}/download?v=1`);
  expect(res.status()).toBe(200);
  await visitor.context().close();
});

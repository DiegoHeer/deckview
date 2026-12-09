import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Analytics page";
const EMPTY = "Analytics empty";
const NAME = "analytics-page-e2e";
const VIEWER = "b@example.com";

let owner: Page;
let deckId: string;
let emptyId: string;

const card = (title: string) =>
  owner.getByRole("article", { name: title, exact: true });

async function upload(name: string, type: string, buffer: Buffer) {
  const res = await owner.request.post("/api/decks", {
    multipart: { file: { name, mimeType: type, buffer } },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId as string;
}

async function openShare(title: string, tab: "People" | "Public link") {
  await owner.goto("/");
  await card(title).getByRole("button", { name: "Share" }).click();
  const dialog = owner.getByRole("dialog", { name: `Share “${title}”` });
  await dialog.getByRole("tab", { name: tab }).click();
  return dialog;
}

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await openAs(page, email);
  return page;
}

test.beforeAll(async ({ browser }) => {
  owner = await signedInPage(browser, ADMIN);
  const pdf = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));
  deckId = await upload(`${TITLE}.pdf`, "application/pdf", pdf);
  emptyId = await upload(
    `${EMPTY}.html`,
    "text/html",
    Buffer.from("<h1>e</h1>"),
  );

  const dialog = await openShare(TITLE, "Public link");
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(NAME);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${NAME}$`),
  );
  const gate = dialog.getByRole("switch", { name: /Ask for email/ });
  await gate.click();
  await expect(gate).toHaveAttribute("aria-checked", "true");
  const download = dialog.getByRole("switch", { name: /Allow download/ });
  await download.click();
  await expect(download).toHaveAttribute("aria-checked", "true");
});

async function visitAsCfo(browser: Browser) {
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/s/${NAME}`);
  await visitor.getByLabel("Your email").fill("cfo@acme.com");
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(visitor.locator(".vcount")).toHaveText("1 / 2");
  return visitor;
}

async function openTab(name: "People" | "Visits") {
  await owner.goto(`/decks/${deckId}/analytics`);
  await owner.getByRole("tab", { name }).click();
}

const firstBar = () => owner.locator("table li").first();

test.afterAll(async () => {
  await owner.context().close();
});

test("the owner sees a gated visitor in People", async ({ browser }) => {
  const visitor = await visitAsCfo(browser);
  await visitor.waitForTimeout(1500);
  await visitor.locator("body").press("ArrowRight");
  await expect(visitor.locator(".vcount")).toHaveText("2 / 2");
  await visitor.waitForTimeout(1000);
  await visitor.close({ runBeforeUnload: true });
  await visitor.context().close();

  // The page marks itself seen after it opens; "new" must stay until reload.
  const marked = owner.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/analytics"),
  );
  await owner.goto(`/decks/${deckId}/analytics`);
  await expect(
    owner.getByRole("heading", { name: `${TITLE} · Analytics` }),
  ).toBeVisible();
  await marked;
  await owner.waitForLoadState("networkidle");
  const stat = (label: string) =>
    owner.locator("dl > div").filter({ hasText: label });
  await expect(stat("visits")).toContainText("1");
  await expect(stat("people")).toContainText("1");

  const row = owner.getByRole("button", { name: /cfo@acme\.com/ });
  await expect(row).toContainText("new");
  await row.click();
  await expect(firstBar()).toContainText(/\d:\d\d/);
});

test("someone with view access gets not found", async ({ browser }) => {
  const dialog = await openShare(TITLE, "People");
  const add = dialog.getByLabel("Add people");
  await add.fill("b@");
  await expect(
    dialog.getByRole("option", { name: new RegExp(VIEWER) }),
  ).toBeVisible();
  await add.press("Enter");
  await expect(owner.getByRole("status")).toHaveText(/^Shared with /);

  const viewer = await signedInPage(browser, VIEWER);
  const res = await viewer.goto(`/decks/${deckId}/analytics`);
  expect(res?.status()).toBe(404);
  await viewer.context().close();
});

test("an empty deck shows the empty text", async () => {
  await owner.goto(`/decks/${emptyId}/analytics`);
  await expect(
    owner.getByText("No one has opened a public link of this deck yet."),
  ).toBeVisible();
});

test("the visits tab lists each visit and opens its slide times", async ({
  browser,
}) => {
  const visitor = await visitAsCfo(browser);
  await visitor.waitForTimeout(1200);
  await visitor.close({ runBeforeUnload: true });
  await visitor.context().close();

  await openTab("Visits");
  const rows = owner.getByRole("button", { name: /cfo@acme\.com/ });
  await expect(rows).toHaveCount(2);
  await rows.last().click();
  await expect(owner.getByText(/^Chrome · /)).toBeVisible();
  await expect(firstBar()).toContainText(/\d:\d\d/);
});

test("a download shows the icon", async ({ browser }) => {
  const visitor = await visitAsCfo(browser);
  const res = await visitor.request.get(`/s/${NAME}/download?v=1`);
  expect(res.status()).toBe(200);
  await visitor.context().close();

  await openTab("Visits");
  const newest = owner.getByRole("button", { name: /cfo@acme\.com/ }).first();
  await expect(newest.getByTitle("Downloaded")).toBeVisible();
  await openTab("People");
  const person = owner.getByRole("button", { name: /cfo@acme\.com/ });
  await expect(person.getByTitle("Downloaded")).toBeVisible();
});

test("pdf bars show page pictures", async () => {
  await openTab("People");
  await owner.getByRole("button", { name: /cfo@acme\.com/ }).click();
  const picture = firstBar().getByRole("img", { name: "Slide 1" });
  await expect(picture).toHaveAttribute("src", /^data:image\/png/);
});

test("a click anywhere on a row opens and closes it", async () => {
  await openTab("People");
  const name = owner.getByRole("button", { name: /cfo@acme\.com/ });
  const lastCell = owner
    .getByRole("row")
    .filter({ has: name })
    .getByRole("cell")
    .last();
  await lastCell.click();
  await expect(name).toHaveAttribute("aria-expanded", "true");
  await expect(firstBar()).toContainText(/\d:\d\d/);
  await lastCell.click();
  await expect(name).toHaveAttribute("aria-expanded", "false");
});

test("the card shows new views until the owner opens analytics", async ({
  browser,
}) => {
  const visitor = await visitAsCfo(browser);
  await visitor.context().close();

  await owner.goto("/");
  const chip = card(TITLE).getByRole("link", {
    name: "1 new view",
    exact: true,
  });
  await expect(chip).toBeVisible();
  await card(TITLE).hover();
  await card(TITLE).getByRole("button", { name: "More" }).click();
  await owner.getByRole("menuitem", { name: "Analytics" }).click();
  await expect(
    owner.getByRole("heading", { name: `${TITLE} · Analytics` }),
  ).toBeVisible();
  await owner.goBack();
  await expect(card(TITLE)).toBeVisible();
  await expect(chip).toHaveCount(0);
});

test("a view share sees no chip and no analytics item", async ({ browser }) => {
  const visitor = await visitAsCfo(browser);
  await visitor.context().close();

  const viewer = await signedInPage(browser, VIEWER);
  await viewer.goto("/");
  await viewer.getByRole("tab", { name: /Shared with me/ }).click();
  const shared = viewer.getByRole("article", { name: TITLE, exact: true });
  await expect(shared).toBeVisible();
  await expect(shared.getByText(/new view/)).toHaveCount(0);
  await expect(shared.getByRole("button", { name: "More" })).toHaveCount(0);
  await viewer.context().close();
});

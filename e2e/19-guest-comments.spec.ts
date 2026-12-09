import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Guest comments";
const NAME = "guest-comments-e2e";
const GUEST = "guest@example.com";
const QUESTION = "Is VAT included?";
const ANSWER = "Yes, VAT is included";

let owner: Page;
let guest: Page;
let deckId: string;

const panelOn = (page: Page) =>
  page.getByRole("complementary", { name: "Comments" });

async function freshPage(browser: Browser) {
  return (await browser.newContext()).newPage();
}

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

async function switchOn(label: RegExp) {
  const dialog = await openLinkTab();
  const option = dialog.getByRole("switch", { name: label });
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "true");
}

async function openPanel(page: Page) {
  await page.locator("body").press("c");
  await expect(panelOn(page)).toBeVisible();
}

async function passGate(page: Page, email: string) {
  await page.goto(`/s/${NAME}`);
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "View deck" }).click();
  await expect(page.locator(".stage iframe")).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  owner = await (await browser.newContext()).newPage();
  await openAs(owner, ADMIN);
  const res = await owner.request.post("/api/decks", {
    multipart: {
      file: {
        name: `${TITLE}.html`,
        mimeType: "text/html",
        buffer: Buffer.from(`<h1>${TITLE}</h1>`),
      },
    },
  });
  expect(res.ok()).toBe(true);
  deckId = (await res.json()).deckId;

  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(NAME);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${NAME}$`),
  );
});

test.afterAll(async () => {
  await guest?.context().close();
  await owner?.context().close();
});

test("a guest passes the email gate and asks a question", async ({
  browser,
}) => {
  await switchOn(/^Ask for email/);
  await switchOn(/^Allow comments/);

  guest = await freshPage(browser);
  await passGate(guest, GUEST);
  await openPanel(guest);

  const panel = panelOn(guest);
  await panel.getByRole("button", { name: "+ Add" }).click();
  await guest.locator(".pins.placing").click();
  await expect(panel.getByText(`Commenting as ${GUEST}`)).toBeVisible();
  await panel.getByPlaceholder("Write a comment…").fill(QUESTION);
  await panel.getByRole("button", { name: "Post", exact: true }).click();
  await expect(panel.getByText(QUESTION)).toBeVisible();
});

test("the team sees the guest thread and replies", async () => {
  await owner.goto(`/decks/${deckId}`);
  await expect(owner.locator(".stage iframe")).toBeVisible();
  await openPanel(owner);

  const panel = panelOn(owner);
  await expect(panel.getByText(QUESTION)).toBeVisible();
  await expect(panel.getByText("guest · not verified")).toBeVisible();

  await panel.getByRole("button", { name: "Reply", exact: true }).click();
  await panel.getByPlaceholder("Write a reply…").fill(ANSWER);
  await panel.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(panel.getByText(ANSWER)).toBeVisible();
});

test("the guest sees the reply after a reload", async () => {
  await guest.reload();
  await expect(guest.locator(".stage iframe")).toBeVisible();
  await openPanel(guest);
  const panel = panelOn(guest);
  await expect(panel.getByText(QUESTION)).toBeVisible();
  await expect(panel.getByText(ANSWER)).toBeVisible();
});

test("a second browser with the same email sees no threads", async ({
  browser,
}) => {
  const other = await freshPage(browser);
  try {
    await passGate(other, GUEST);
    await openPanel(other);
    const panel = panelOn(other);
    await expect(panel.getByText("No comments on this slide.")).toBeVisible();
    await panel.getByRole("tab", { name: "All" }).click();
    await expect(panel.getByText(QUESTION)).toHaveCount(0);
    await expect(other.locator(".pin")).toHaveCount(0);
  } finally {
    await other.context().close();
  }
});

test("turning the email gate off turns comments off", async () => {
  const dialog = await openLinkTab();
  const gate = dialog.getByRole("switch", { name: /^Ask for email/ });
  await gate.click();
  await expect(gate).toHaveAttribute("aria-checked", "false");

  const comments = dialog.getByRole("switch", { name: /^Allow comments/ });
  await expect(comments).toHaveAttribute("aria-checked", "false");
  await expect(comments).toBeDisabled();
  await expect(
    dialog.getByText("Turn on “Ask for email” first."),
  ).toBeVisible();
});

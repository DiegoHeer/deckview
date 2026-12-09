import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Comment analytics";
const NAME = "comment-analytics-e2e";
const GUEST = "marked@example.com";
const QUESTION = "Where is the discount?";

let owner: Page;
let deckId: string;

const panelOn = (page: Page) =>
  page.getByRole("complementary", { name: "Comments" });

const mark = (scope: Locator) => scope.getByRole("img", { name: "1 comments" });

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

async function guestComments(browser: Browser) {
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/s/${NAME}`);
  await guest.getByLabel("Your email").fill(GUEST);
  await guest.getByRole("button", { name: "View deck" }).click();
  await expect(guest.locator(".vcount")).toHaveText("1 / 2");
  await guest.locator("body").press("c");
  const panel = panelOn(guest);
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "+ Add" }).click();
  await guest.locator(".pins.placing").click();
  await panel.getByPlaceholder("Write a comment…").fill(QUESTION);
  await panel.getByRole("button", { name: "Post", exact: true }).click();
  await expect(panel.getByText(QUESTION)).toBeVisible();
  await guest.waitForTimeout(1200);
  await guest.close({ runBeforeUnload: true });
  await guest.context().close();
}

test.beforeAll(async ({ browser }) => {
  owner = await (await browser.newContext()).newPage();
  await openAs(owner, ADMIN);
  const pdf = readFileSync(join(process.cwd(), "e2e/fixtures/slides.pdf"));
  const res = await owner.request.post("/api/decks", {
    multipart: {
      file: {
        name: `${TITLE}.pdf`,
        mimeType: "application/pdf",
        buffer: pdf,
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
  await switchOn(/^Ask for email/);
  await switchOn(/^Allow comments/);
});

test.afterAll(async () => {
  await owner?.context().close();
});

test("a guest comment shows as a mark on the person, the visit and the slide", async ({
  browser,
}) => {
  await guestComments(browser);

  await owner.goto(`/decks/${deckId}/analytics`);
  const person = owner.getByRole("row").filter({ hasText: GUEST });
  await expect(mark(person)).toBeVisible();
  await person.getByRole("button", { name: new RegExp(GUEST) }).click();
  await expect(mark(owner.locator("table li"))).toBeVisible();

  await owner.getByRole("tab", { name: "Visits" }).click();
  const visit = owner.getByRole("row").filter({ hasText: GUEST });
  await expect(mark(visit)).toBeVisible();
});

test("the slide mark opens the viewer on that thread", async () => {
  await owner.goto(`/decks/${deckId}/analytics`);
  await owner.getByRole("button", { name: new RegExp(GUEST) }).click();
  await owner.locator("table li").getByRole("link").click();

  await expect(owner).toHaveURL(new RegExp(`/decks/${deckId}\\?v=1&comment=`));
  const panel = panelOn(owner);
  await expect(panel).toBeVisible();
  await expect(panel.getByText(QUESTION)).toBeVisible();
  await expect(panel.locator(".cthread.on")).toBeVisible();
});

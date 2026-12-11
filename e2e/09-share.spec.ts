import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Share test";
const B = "b@example.com";
const MEMBER = "c@example.com";
const NEW = "share-new@example.com";

let owner: Page;
let b: Page;
let deckId: string;

const card = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true });

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await openAs(page, email);
  return page;
}

async function upload(page: Page, name: string): Promise<string> {
  const res = await page.request.post("/api/decks", {
    multipart: {
      file: {
        name,
        mimeType: "text/html",
        buffer: Buffer.from("<h1>share</h1>"),
      },
    },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).deckId;
}

async function openShare(page: Page, title: string) {
  await page.goto("/");
  await card(page, title).getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog", { name: `Share “${title}”` });
  await dialog.getByRole("tab", { name: "Team" }).click();
  return dialog;
}

async function sharedWithMe(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: /Shared with me/ }).click();
  return card(page, TITLE);
}

test.beforeAll(async ({ browser }) => {
  owner = await signedInPage(browser, ADMIN);
  b = await signedInPage(browser, B);
  deckId = await upload(owner, `${TITLE}.html`);
});

test("the owner sees the share dialog", async () => {
  const dialog = await openShare(owner, TITLE);
  await expect(
    dialog.getByText("Links always show the newest version."),
  ).toBeVisible();
  await expect(dialog.getByText(ADMIN, { exact: true })).toBeVisible();
  await expect(dialog.getByText("Owner", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Not shared with anyone yet")).toBeVisible();
  await dialog.getByLabel("Add teammate").fill("zzz");
  await expect(
    dialog.getByText("No one found. Type a full email to invite."),
  ).toBeVisible();
});

test("the owner shares with a person, who can view only", async () => {
  const dialog = await openShare(owner, TITLE);
  const add = dialog.getByLabel("Add teammate");
  await add.fill("b@");
  await expect(
    dialog.getByRole("option", { name: new RegExp(B) }),
  ).toBeVisible();
  await add.press("Enter");
  await expect(owner.getByRole("status")).toHaveText(/^Shared with /);
  await expect(add).toBeFocused();
  await expect(dialog.getByLabel(/^Access for /)).toHaveValue("view");

  await b.goto("/");
  await expect(b.getByRole("tab", { name: /Shared with me/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const shared = card(b, TITLE);
  await expect(shared).toBeVisible();
  await expect(shared.getByRole("button", { name: "Share" })).toHaveCount(0);
  await expect(
    shared.getByRole("button", { name: "Upload new version" }),
  ).toHaveCount(0);
  await b.goto(`/decks/${deckId}`);
  await expect(b.getByRole("button", { name: "Full screen" })).toBeVisible();
  await expect(b.getByRole("button", { name: "Share" })).toHaveCount(0);
});

test("the person's first own deck shows on their own tab", async () => {
  await b.goto("/");
  const mine = b.getByRole("tab", { name: /Private and shared by me/ });
  await expect(mine).toHaveAttribute("aria-selected", "false");
  await b.getByLabel("Choose a deck file").setInputFiles({
    name: "B own deck.html",
    mimeType: "text/html",
    buffer: Buffer.from("<h1>mine</h1>"),
  });
  await expect(mine).toHaveAttribute("aria-selected", "true");
  await expect(card(b, "B own deck")).toBeVisible();
});

test("the owner lets the person upload versions", async () => {
  const dialog = await openShare(owner, TITLE);
  await dialog.getByLabel(/^Access for /).selectOption("upload");
  await expect(owner.getByRole("status")).toHaveText("Access changed");

  const shared = await sharedWithMe(b);
  await expect(
    shared.getByRole("button", { name: "Upload new version" }),
  ).toBeVisible();
});

test("the owner removes the person", async () => {
  const dialog = await openShare(owner, TITLE);
  await dialog.getByLabel(/^Access for /).selectOption("remove");
  await expect(owner.getByRole("status")).toHaveText("Access removed");
  await expect(dialog.getByLabel(/^Access for /)).toHaveCount(0);

  await expect(await sharedWithMe(b)).toHaveCount(0);
});

test("the arrow keys pick a person from the list", async () => {
  const dialog = await openShare(owner, TITLE);
  const add = dialog.getByLabel("Add teammate");
  await add.fill("b@");
  const option = dialog.getByRole("option", { name: new RegExp(B) });
  await expect(option).toHaveAttribute("aria-selected", "false");
  await add.press("ArrowDown");
  await expect(option).toHaveAttribute("aria-selected", "true");
  const id = await option.getAttribute("id");
  expect(id).toBeTruthy();
  await expect(add).toHaveAttribute("aria-activedescendant", id ?? "");
  await add.press("Enter");
  await expect(owner.getByRole("status")).toHaveText(/^Shared with /);

  await dialog.getByLabel(/^Access for /).selectOption("remove");
  await expect(owner.getByRole("status")).toHaveText("Access removed");
});

test("an admin invites a new email and shares in one step", async () => {
  const dialog = await openShare(owner, TITLE);
  const add = dialog.getByLabel("Add teammate");
  await add.fill(NEW);
  await expect(
    dialog.getByRole("button", { name: `Invite ${NEW} and share` }),
  ).toBeVisible();
  await add.press("Enter");
  await expect(owner.getByRole("status")).toHaveText(`Shared with ${NEW}`);
  await expect(
    dialog.getByRole("button", { name: "Copy sign-in link" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();

  await owner.goto("/settings/users");
  await expect(owner.locator("[data-row]", { hasText: NEW })).toContainText(
    "Invited",
  );
});

test("the viewer has a Share button for the owner", async () => {
  await owner.goto(`/decks/${deckId}`);
  await owner.getByRole("button", { name: "Share" }).click();
  await expect(
    owner.getByRole("dialog", { name: `Share “${TITLE}”` }),
  ).toBeVisible();
  await owner.keyboard.press("f");
  await expect(
    owner.getByRole("button", { name: "Full screen" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("a member cannot invite a new email", async ({ page }) => {
  await openAs(page, MEMBER);
  await upload(page, "Member deck.html");
  const dialog = await openShare(page, "Member deck");
  await dialog.getByLabel("Add teammate").fill("zzz");
  await expect(
    dialog.getByText("No one found.", { exact: true }),
  ).toBeVisible();
  await dialog.getByLabel("Add teammate").fill("nobody@example.com");
  await expect(
    dialog.getByText("Not in DeckView yet. Ask an admin to invite them."),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Invite / })).toHaveCount(0);
});

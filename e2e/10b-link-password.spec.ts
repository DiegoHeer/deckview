import { expect, type Locator, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

// Runs before 11-public-viewer: its last test rate-limits /s/* for an hour.
test.describe.configure({ mode: "serial" });

const TITLE = "Pitch password";
const name = "pitch-password-e2e";
const deck = (page: Page) =>
  page.frameLocator("iframe").getByRole("heading", { name: "v1" });

let owner: Page;
let visitor: Page;
let password = "";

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

async function savePassword(dialog: Locator, value?: string) {
  const field = dialog.getByLabel("Link password");
  if (value !== undefined) await field.fill(value);
  const saved = await field.inputValue();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(owner.getByText("Password saved")).toBeVisible();
  await expect(dialog.getByText(/^Password set · /)).toBeVisible();
  return saved;
}

async function setOption(label: RegExp, on: boolean) {
  const dialog = await openLinkTab();
  const option = dialog.getByRole("switch", { name: label });
  if ((await option.getAttribute("aria-checked")) !== String(on)) {
    await option.click();
  }
  await expect(option).toHaveAttribute("aria-checked", String(on));
}

async function freshVisitor(page: Page) {
  const next = await (await page.context().browser()?.newContext())?.newPage();
  if (!next) throw new Error("no browser");
  return next;
}

const visit = (page = visitor) => page.goto(`/s/${name}`);

test.beforeAll(async ({ browser }) => {
  owner = await (await browser.newContext()).newPage();
  await openAs(owner, ADMIN);
  visitor = await (await browser.newContext()).newPage();

  const upload = await owner.request.post("/api/decks", {
    multipart: {
      file: {
        name: `${TITLE}.html`,
        mimeType: "text/html",
        buffer: Buffer.from("<h1>v1</h1>"),
      },
    },
  });
  expect(upload.ok()).toBe(true);

  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await dialog.getByLabel("Link name").fill(name);
  await expect(dialog.getByText("Available")).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    new RegExp(`/s/${name}$`),
  );
});

test("password only", async () => {
  const dialog = await openLinkTab();
  await dialog.getByRole("switch", { name: /Ask for password/ }).click();
  await expect(dialog.getByLabel("Link password")).toHaveValue(
    /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/,
  );
  password = await savePassword(dialog);

  await visit();
  await expect(visitor.getByText("Enter the password to view.")).toBeVisible();
  await expect(visitor.getByLabel("Your email")).toHaveCount(0);
  const field = visitor.getByLabel("Password", { exact: true });
  await field.fill("wrong-password");
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(visitor.getByText("Wrong password. Try again.")).toHaveAttribute(
    "role",
    "alert",
  );

  await field.fill(password);
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(deck(visitor)).toBeVisible();
  await visitor.reload();
  await expect(deck(visitor)).toBeVisible();
});

test("download needs the password", async ({ browser }) => {
  await setOption(/Allow download/, true);
  const stranger = await (await browser.newContext()).newPage();
  const refused = await stranger.request.get(`/s/${name}/download?v=1`);
  expect(refused.status()).toBe(404);
  await stranger.context().close();

  const allowed = await visitor.request.get(`/s/${name}/download?v=1`);
  expect(allowed.status()).toBe(200);
});

test("a new password asks again", async () => {
  const dialog = await openLinkTab();
  await dialog.getByRole("button", { name: "Change password" }).click();
  password = await savePassword(dialog, "newpass1");

  await visit();
  await expect(visitor.getByText("Enter the password to view.")).toBeVisible();
  await visitor.getByLabel("Password", { exact: true }).fill(password);
  await visitor.getByRole("button", { name: "View deck" }).click();
  await expect(deck(visitor)).toBeVisible();
});

test("email and password", async () => {
  await setOption(/Ask for email/, true);
  const guest = await freshVisitor(visitor);
  await visit(guest);
  await expect(
    guest.getByText("Enter your email and the password to view."),
  ).toBeVisible();
  await guest.getByLabel("Your email").fill("guest@customer.com");
  await guest.getByLabel("Password", { exact: true }).fill(password);
  await guest.getByRole("button", { name: "View deck" }).click();
  await expect(deck(guest)).toBeVisible();
  await guest.context().close();
});

test("password off", async () => {
  const dialog = await openLinkTab();
  await dialog.getByRole("switch", { name: /Ask for password/ }).click();
  await expect(owner.getByText("Password removed")).toBeVisible();
  await setOption(/Ask for email/, false);

  const guest = await freshVisitor(visitor);
  await visit(guest);
  await expect(deck(guest)).toBeVisible();
  await guest.context().close();
});

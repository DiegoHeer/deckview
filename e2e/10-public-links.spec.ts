import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const TITLE = "Public test";
const OTHER = "Other public";

let owner: Page;

const card = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true });

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await openAs(page, email);
  return page;
}

async function upload(page: Page, name: string) {
  const res = await page.request.post("/api/decks", {
    multipart: {
      file: {
        name,
        mimeType: "text/html",
        buffer: Buffer.from("<h1>public</h1>"),
      },
    },
  });
  expect(res.ok()).toBe(true);
}

async function openLinkTab(title: string) {
  await owner.goto("/");
  await card(owner, title).getByRole("button", { name: "Share" }).click();
  const dialog = owner.getByRole("dialog", { name: `Share “${title}”` });
  await dialog.getByRole("tab", { name: "Public link" }).click();
  return dialog;
}

const toast = () => owner.getByRole("status");

test.beforeAll(async ({ browser }) => {
  owner = await signedInPage(browser, ADMIN);
  await upload(owner, `${TITLE}.html`);
  await upload(owner, `${OTHER}.html`);
});

test("the owner creates a public link", async () => {
  const dialog = await openLinkTab(TITLE);
  await expect(dialog.getByText("No public link yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await expect(toast()).toHaveText("Public link created");
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    /\/s\/[a-z]+-[a-z]+(-\d\d)?$/,
  );
  await expect(dialog.getByRole("img", { name: "QR code" })).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(
    card(owner, TITLE).getByText("Public", { exact: true }),
  ).toBeVisible();
});

test("the name check is live", async () => {
  const dialog = await openLinkTab(TITLE);
  const name = dialog.getByLabel("Link name");
  await name.fill("KVE Pitch");
  await expect(name).toHaveValue("kve-pitch");
  await expect(dialog.getByText("Available")).toBeVisible();
  await expect(
    dialog.getByText("The old link stops working right away."),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(toast()).toHaveText(
    "Link renamed. The old link no longer works.",
  );
  await expect(dialog.getByLabel("Link address")).toHaveValue(
    /\/s\/kve-pitch$/,
  );
});

test("a taken name is refused", async () => {
  const dialog = await openLinkTab(OTHER);
  await dialog.getByRole("button", { name: "Create public link" }).click();
  await expect(toast()).toHaveText("Public link created");
  await dialog.getByLabel("Link name").fill("kve-pitch");
  await expect(dialog.getByText("Already taken")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save name" }),
  ).toBeDisabled();
});

test("options save", async () => {
  let dialog = await openLinkTab(TITLE);
  const download = () => dialog.getByRole("switch", { name: /Allow download/ });
  await download().click();
  await expect(toast()).toHaveText("Link updated");
  await expect(download()).toHaveAttribute("aria-checked", "true");

  dialog = await openLinkTab(TITLE);
  await expect(download()).toHaveAttribute("aria-checked", "true");

  await dialog.getByRole("switch", { name: /Expires/ }).click();
  await expect(toast()).toHaveText("Link updated");
  const tomorrow = new Date(Date.now() + 86_400_000);
  const day = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, "0"),
    String(tomorrow.getDate()).padStart(2, "0"),
  ].join("-");
  await dialog.getByLabel("Expiry date").fill(day);
  await dialog.getByLabel("Expiry date").press("Enter");
  await expect(toast()).toHaveText("Link updated");
  await expect(dialog.getByLabel("Expiry date")).toHaveValue(day);
});

test("verify-email sub-switch needs email setup", async () => {
  const dialog = await openLinkTab(TITLE);
  const setOption = async (name: RegExp, on: boolean) => {
    const option = dialog.getByRole("switch", { name });
    await option.click();
    await expect(toast()).toHaveText("Link updated");
    await expect(option).toHaveAttribute("aria-checked", String(on));
  };
  const verify = dialog.getByRole("switch", { name: /Verify the email/ });
  await expect(verify).toBeHidden();
  await setOption(/Ask for email/, true);
  await expect(verify).toBeVisible();
  await expect(verify).toBeDisabled();
  await expect(dialog.getByText("Needs email setup")).toBeVisible();
  await setOption(/Ask for email/, false);
});

test("revoke", async () => {
  const dialog = await openLinkTab(TITLE);
  await dialog.getByRole("button", { name: "Revoke link" }).click();
  await expect(toast()).toHaveText("Link revoked. It no longer works.");
  await expect(dialog.getByText("No public link yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(
    card(owner, TITLE).getByText("Public", { exact: true }),
  ).toHaveCount(0);
});

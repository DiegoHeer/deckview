import { type Browser, expect, type Page, test } from "@playwright/test";
import { ADMIN, openAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const LEAVER = "leaver@example.com";

const card = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true });

async function openCardMenu(page: Page, title: string) {
  await card(page, title).getByRole("button", { name: "More" }).click();
  return page.getByRole("menu");
}

async function signedInPage(browser: Browser, email: string, path?: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAs(page, email, path);
  return page;
}

test("the owner renames a deck from the card menu", async ({ page }) => {
  await openAs(page, ADMIN);
  const menu = await openCardMenu(page, "Hiring plan");
  await menu.getByRole("menuitem", { name: "Rename" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename deck" });
  const title = dialog.getByLabel("Title");
  await expect(title).toHaveValue("Hiring plan");
  await title.fill(" ");
  await title.press("Enter");
  await expect(dialog.getByRole("alert")).toHaveText(
    "Enter a title of 1 to 120 characters.",
  );
  await title.fill("Hiring 2027");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Renamed");
  await expect(card(page, "Hiring 2027")).toBeVisible();
  await expect(card(page, "Hiring plan")).toHaveCount(0);
});

test("the owner deletes a deck after a confirm", async ({ page }) => {
  await openAs(page, ADMIN);
  page.once("dialog", (dialog) => dialog.accept());
  const menu = await openCardMenu(page, "big");
  await menu.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("status")).toHaveText("“big” deleted");
  await expect(card(page, "big")).toHaveCount(0);
});

test("decks of a removed person can be given away or deleted", async ({
  browser,
}) => {
  const admin = await signedInPage(browser, ADMIN, "/settings/users");
  await admin.getByLabel("Email to invite").fill(LEAVER);
  await admin.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(admin.getByRole("status")).toHaveText(
    `Invited ${LEAVER}. Send them the sign-in link.`,
  );
  await admin.getByLabel("Email to invite").fill(LEAVER);
  await admin.getByRole("button", { name: "Invite", exact: true }).click();
  const error = admin
    .getByRole("alert")
    .filter({ hasText: "Already in DeckView" });
  await expect(error).toBeVisible();
  await expect(admin.getByLabel("Email to invite")).toHaveAttribute(
    "aria-describedby",
    (await error.getAttribute("id")) ?? "no id",
  );

  const leaver = await signedInPage(browser, LEAVER);
  for (const name of ["Leaver one.html", "Leaver two.html"]) {
    const res = await leaver.request.post("/api/decks", {
      multipart: {
        file: {
          name,
          mimeType: "text/html",
          buffer: Buffer.from("<h1>x</h1>"),
        },
      },
    });
    expect(res.status()).toBe(201);
  }
  await leaver.context().close();

  await admin.reload();
  const row = admin.locator("[data-row]", { hasText: LEAVER });
  admin.once("dialog", (dialog) => {
    expect(dialog.message()).toBe(
      `Remove ${LEAVER}? Their decks stay, under Decks without an owner.`,
    );
    return dialog.accept();
  });
  await row.getByRole("button", { name: /^More for/ }).click();
  await admin.getByRole("menuitem", { name: "Remove" }).click();
  await expect(row).toHaveCount(0);

  const orphans = admin.getByRole("region", { name: "Decks without an owner" });
  await expect(orphans.locator("[data-orphan]")).toHaveCount(2);

  const one = orphans.locator("[data-orphan]", { hasText: "Leaver one" });
  await one
    .getByLabel("Give Leaver one to")
    .selectOption({ label: `Test ${ADMIN}` });
  await one.getByRole("button", { name: "Give" }).click();
  await expect(admin.getByRole("status")).toHaveText(`Given to Test ${ADMIN}`);
  await expect(orphans.locator("[data-orphan]")).toHaveCount(1);

  admin.once("dialog", (dialog) => dialog.accept());
  await orphans.getByRole("button", { name: "Delete" }).click();
  await expect(admin.getByRole("status")).toHaveText("“Leaver two” deleted");
  await expect(orphans).toHaveCount(0);

  await admin.goto("/");
  await expect(card(admin, "Leaver one")).toBeVisible();
  await admin.context().close();
});

import { expect, type Page, test } from "@playwright/test";

// One database for the whole file: tests run in order and build on each other.
test.describe.configure({ mode: "serial" });

const ADMIN = "admin@example.com";

async function signIn(page: Page, email: string, from = "/sign-in") {
  await page.goto(from);
  const appOrigin = new URL(page.url()).origin;
  await page.getByRole("button", { name: /^Sign in with/ }).click();
  await page.locator('input[name="username"]').fill(email);
  await page.locator('[type="submit"]').click();
  await page.waitForURL(
    (url) => url.origin === appOrigin && !url.pathname.startsWith("/api/auth/"),
  );
}

async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: "Account" }).click();
  return page.getByRole("menu");
}

async function signOut(page: Page) {
  const menu = await openAccountMenu(page);
  await menu.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("**/sign-in");
}

test("an empty DeckView sends visitors to onboarding", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/onboarding$/);
});

test("the first login becomes the admin", async ({ page }) => {
  await signIn(page, ADMIN, "/onboarding");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Your decks" })).toBeVisible();
  const menu = await openAccountMenu(page);
  await expect(menu).toContainText(`Admin · ${ADMIN}`);
});

test("onboarding is closed once someone has signed in", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/$/);
});

test("sign out ends the session", async ({ page }) => {
  await signIn(page, ADMIN);
  await signOut(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("an email that is not invited gets no session", async ({ page }) => {
  await signIn(page, "stranger@example.com");
  await expect(page).toHaveURL(/\/not-invited/);
  await expect(
    page.getByRole("heading", { name: "You are not invited" }),
  ).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
});

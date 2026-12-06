import type { Page } from "@playwright/test";

export const ADMIN = "admin@example.com";

export async function signIn(page: Page, email: string, from = "/sign-in") {
  await page.goto(from);
  const appOrigin = new URL(page.url()).origin;
  await page.getByRole("button", { name: /^Sign in with/ }).click();
  await page.locator('input[name="username"]').fill(email);
  await page.locator('[type="submit"]').click();
  await page.waitForURL(
    (url) => url.origin === appOrigin && !url.pathname.startsWith("/api/auth/"),
  );
}

export async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: "Account" }).click();
  return page.getByRole("menu");
}

export async function signOut(page: Page) {
  const menu = await openAccountMenu(page);
  await menu.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("**/sign-in");
}

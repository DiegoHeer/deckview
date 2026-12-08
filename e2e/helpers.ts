import { type Cookie, type Page, test } from "@playwright/test";

export const ADMIN = "admin@example.com";

const sessions = new Map<string, Cookie[]>();

// Opens a page as this user. The first call signs in through OIDC; later calls
// reuse that session, so the suite stays under the sign-in rate limit.
export async function openAs(page: Page, email: string, path = "/") {
  if (await resumeSession(page, email, path)) return;
  await signIn(page, email, signInPathFor(path));
  sessions.set(email, await page.context().cookies());
}

async function resumeSession(page: Page, email: string, path: string) {
  const cookies = sessions.get(email);
  if (!cookies) return false;
  await page.context().addCookies(cookies);
  await page.goto(path);
  return !new URL(page.url()).pathname.startsWith("/sign-in");
}

const signInPathFor = (path: string) =>
  path === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(path)}`;

export async function signIn(page: Page, email: string, from = "/sign-in") {
  const appOrigin = await startSignIn(page, from);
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

// The app allows 30 sign-in starts per minute from one address, and the suite
// can go over that: wait out the limit, without counting it against the test.
async function startSignIn(page: Page, from: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto(from);
    const appOrigin = new URL(page.url()).origin;
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/auth/sign-in/")),
      page.getByRole("button", { name: /^Sign in with/ }).click(),
    ]);
    if (res.status() !== 429) return appOrigin;
    const wait = Number(res.headers()["x-retry-after"] ?? 60) * 1000 + 250;
    const info = test.info();
    info.setTimeout(info.timeout + wait);
    await page.waitForTimeout(wait);
  }
  throw new Error("Sign-in stayed rate limited");
}

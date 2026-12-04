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

test("the first login becomes the admin and invites people", async ({
  page,
}) => {
  await signIn(page, ADMIN, "/onboarding");
  await expect(page).toHaveURL(/\/onboarding\/invite$/);
  await expect(
    page.getByRole("heading", { name: "You are the admin" }),
  ).toBeVisible();

  const email = page.getByLabel("Email to invite");
  const add = page.getByRole("button", { name: "Add" });
  await email.fill("nope");
  await add.click();
  await expect(page.getByText("Enter a valid email address")).toHaveAttribute(
    "role",
    "alert",
  );
  await email.fill("a@example.com");
  await add.click();
  await page.getByRole("button", { name: "Remove this email" }).click();
  await email.fill("B@example.com");
  await email.press("Enter");
  // The last email is still in the input: Send must not drop it.
  await email.fill("c@example.com");
  await page.getByRole("button", { name: "Send 2 invites" }).click();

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

test("the account menu closes with Escape", async ({ page }) => {
  await signIn(page, ADMIN);
  const menu = await openAccountMenu(page);
  await expect(menu.getByRole("menuitem", { name: "People" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "Account" })).toBeFocused();
});

test("a signed-out visit keeps the page to return to", async ({ page }) => {
  await page.goto("/people?tab=invited");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fpeople%3Ftab%3Dinvited$/);
});

test("a signed-out API call gets 401, not the sign-in page", async ({
  request,
}) => {
  const res = await request.get("/api/decks", { maxRedirects: 0 });
  expect(res.status()).toBe(401);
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

const INVITEE = "invitee@example.com";

function personRow(page: Page, email: string) {
  return page.locator("[data-row]", { hasText: email });
}

test("the admin opens People from the account menu", async ({ page }) => {
  await signIn(page, ADMIN);
  const menu = await openAccountMenu(page);
  await menu.getByRole("menuitem", { name: "People" }).click();
  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
  await expect(personRow(page, ADMIN)).toContainText("Active");
  await expect(personRow(page, "b@example.com")).toContainText("Invited");
  await expect(personRow(page, "c@example.com")).toContainText("Invited");
  await expect(personRow(page, "a@example.com")).toHaveCount(0);
});

test("the admin invites someone once", async ({ page }) => {
  await signIn(page, ADMIN, "/sign-in?next=%2Fpeople");
  await expect(page).toHaveURL(/\/people$/);
  const email = page.getByLabel("Email to invite");
  await email.fill("Invitee@Example.com");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    `Invite sent to ${INVITEE}`,
  );
  await expect(personRow(page, INVITEE)).toContainText("Invited");

  await email.fill(INVITEE);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText("Already in DeckView")).toBeVisible();
});

test("an invited member gets in, without People", async ({ page }) => {
  await signIn(page, INVITEE);
  await expect(page).toHaveURL(/\/$/);
  const menu = await openAccountMenu(page);
  await expect(menu).toContainText(`Member · ${INVITEE}`);
  await expect(menu.getByRole("menuitem", { name: "People" })).toHaveCount(0);
  const res = await page.goto("/people");
  expect(res?.status()).toBe(404);
});

test("the admin promotes and then removes the member", async ({ page }) => {
  await signIn(page, ADMIN, "/sign-in?next=%2Fpeople");
  const row = personRow(page, INVITEE);
  await expect(row).toContainText("Active");
  await expect(row).toContainText(`Test ${INVITEE}`);

  await row.getByRole("button", { name: /^More for/ }).click();
  await page.getByRole("menuitem", { name: "Make admin" }).click();
  await expect(row).toContainText("Admin");

  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: /^More for/ }).click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect(row).toHaveCount(0);
});

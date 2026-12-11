import { expect, test } from "@playwright/test";
import { ADMIN, openAccountMenu, openAs } from "./helpers";

// An active member since 09-share.
const MEMBER = "c@example.com";

// e2e runs without SMTP: the page shows why the switches do nothing.
test("the admin opens the Email settings", async ({ page }) => {
  await openAs(page, ADMIN);
  const menu = await openAccountMenu(page);
  await menu.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings\/users$/);

  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("link", { name: "Email" })
    .click();
  await expect(page).toHaveURL(/\/settings\/email$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Email" }),
  ).toBeVisible();
  await expect(page.getByText("Email is off: SMTP is not set.")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Send email" })).toBeDisabled();
  await expect(page.getByRole("switch", { name: /Link codes/ })).toBeDisabled();
  await expect(page.getByText("always on")).toBeVisible();
});

test("a member cannot open the Email settings", async ({ page }) => {
  await openAs(page, MEMBER);
  const res = await page.goto("/settings/email");
  expect(res?.status()).toBe(404);
});

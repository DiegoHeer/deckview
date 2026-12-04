import { expect, test } from "@playwright/test";

test("health answers ok", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("onboarding page renders with its styles", async ({ page, request }) => {
  await page.goto("/onboarding");
  await expect(page).toHaveTitle("DeckView");
  await expect(
    page.getByRole("heading", { name: "Welcome to DeckView" }),
  ).toBeVisible();
  const css = await page
    .locator('link[rel="stylesheet"]')
    .first()
    .getAttribute("href");
  expect(css).toBeTruthy();
  expect((await request.get(css ?? "")).status()).toBe(200);
});

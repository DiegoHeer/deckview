import { expect, test } from "@playwright/test";
import { card } from "../lib/app";
import { DECK, TITLE } from "../lib/files";
import { PEOPLE } from "../lib/people";
import { recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

// The versions clip: version 2 changes the estimate; v1 opens on the same slide.
test("versions: switch versions on the same slide", async ({ page }) => {
  await signInAs(page, PEOPLE.maya);
  const deck = page.frameLocator("iframe");
  const count = page.locator(".vcount");

  await recordClip(
    page,
    "versions",
    async (h) => {
      await page.waitForTimeout(600);
      const target = card(page, TITLE.html);
      await h.drop([DECK.v2], target);
      await expect(target.getByText("v2")).toBeVisible({ timeout: 30_000 });
      await h.click(target.getByRole("link", { name: TITLE.html }).first());
      await expect(page.locator("iframe")).toBeVisible();
      await h.pause("look");
      await page.keyboard.press("End");
      await h.pause("look");
      await page.keyboard.press("ArrowLeft");
      await expect(count).toHaveText("11 / 12");
      await expect(deck.getByText("€22,400").first()).toBeVisible();
      await h.pause("result");

      await h.click(page.getByRole("button", { name: "v2, switch version" }));
      await h.click(page.getByRole("menuitem", { name: /Version 1/ }));
      await expect(count).toHaveText("11 / 12");
      await expect(deck.getByText("€24,800").first()).toBeVisible();
      await h.pause("result");
      await h.click(page.getByRole("button", { name: "Make current" }));
      await expect(page.getByRole("status")).toBeVisible();
    },
    { seed: 61 },
  );
});

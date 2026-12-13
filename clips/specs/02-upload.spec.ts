import { expect, test } from "@playwright/test";
import { card, deckList } from "../lib/app";
import { DECK, TITLE } from "../lib/files";
import { PEOPLE } from "../lib/people";
import { recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

// The upload clip: a PowerPoint file goes in, and its slide-1 picture shows on the card.
test("upload: a PowerPoint file gets its picture", async ({ page }) => {
  await signInAs(page, PEOPLE.maya);
  await recordClip(
    page,
    "upload",
    async (h) => {
      await page.waitForTimeout(600);
      await h.drop([DECK.pptx], deckList(page));
      const picture = card(page, TITLE.pptx).locator("img");
      await expect(picture).toBeVisible({ timeout: 60_000 });
      await h.pause("result");
    },
    { seed: 21 },
  );
});

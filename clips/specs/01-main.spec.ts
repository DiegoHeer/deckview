import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { card, deckList, phonePage } from "../lib/app";
import { encode, sideBySideArgs } from "../lib/encode";
import { DECK, LINK_NAME, TITLE } from "../lib/files";
import { PEOPLE } from "../lib/people";
import { RAW, recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

// The main clip: upload a deck, make a public link with a QR code, open it on a phone.
test("main: upload, share, open on a phone", async ({ page, browser }) => {
  await signInAs(page, PEOPLE.maya);
  let link = "";

  const started = Date.now();
  const desktop = await recordClip(
    page,
    "parts/main-desktop",
    async (h) => {
      await page.waitForTimeout(600);
      await h.drop([DECK.html], deckList(page));
      const deck = card(page, TITLE.html);
      await expect(deck).toBeVisible({ timeout: 30_000 });
      await h.click(deck.getByRole("link", { name: TITLE.html }).first());

      await h.click(page.getByRole("button", { name: "Share" }));
      const dialog = page.getByRole("dialog");
      await h.click(dialog.getByRole("button", { name: "Create public link" }));
      await h.type(dialog.getByLabel("Link name"), LINK_NAME, {
        replace: true,
      });
      await h.click(dialog.getByRole("button", { name: "Save name" }));
      const address = dialog.getByLabel("Link address");
      await expect(address).toHaveValue(new RegExp(`/s/${LINK_NAME}$`));
      await expect(dialog.getByRole("img", { name: "QR code" })).toBeVisible();
      link = await address.inputValue();
    },
    { seed: 11 },
  );
  const desktopSeconds = (Date.now() - started) / 1000;

  const phone = await phonePage(browser);
  const phoneClip = await recordClip(
    phone,
    "parts/main-phone",
    async (h) => {
      await phone.goto(link);
      await expect(phone.locator("iframe")).toBeVisible();
      await phone.waitForTimeout(900);
      await h.swipeLeft();
      await h.swipeLeft();
    },
    { seed: 12, touch: true },
  );
  await phone.context().close();

  await encode(
    sideBySideArgs(desktop, phoneClip, join(RAW, "main.webm"), {
      delayRight: Math.max(0, desktopSeconds - 1.5),
    }),
  );
});

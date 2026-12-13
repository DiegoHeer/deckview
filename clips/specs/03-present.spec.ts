import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { card, phonePage } from "../lib/app";
import { encode, sideBySideArgs } from "../lib/encode";
import { TITLE } from "../lib/files";
import { PEOPLE } from "../lib/people";
import { RAW, recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

// The present clip: the deck in full screen, a phone pairs by QR code and taps Next twice.
test("present: a phone drives the big screen", async ({ page, browser }) => {
  await signInAs(page, PEOPLE.maya);
  await card(page, TITLE.html)
    .getByRole("link", { name: TITLE.html })
    .first()
    .click();
  await expect(page.locator("iframe")).toBeVisible();
  const phone = await phonePage(browser);
  const count = page.locator(".vcount");

  const screenStarted = Date.now();
  let phoneStarted = 0;
  let phoneClip = "";
  const screen = await recordClip(
    page,
    "parts/present-screen",
    async (h) => {
      await page.waitForTimeout(700);
      await page.keyboard.press("f");
      await h.pause("result");
      await page.keyboard.press("r");
      const dialog = page.getByRole("dialog", { name: "Scan with your phone" });
      const url = await dialog.getByText("/remote/").textContent();
      const pairPath = new URL(url ?? "").pathname;
      await h.hold();

      phoneStarted = Date.now();
      phoneClip = await recordClip(
        phone,
        "parts/present-phone",
        async (p) => {
          await phone.goto(pairPath);
          const next = phone.getByRole("button", { name: "Next" });
          await expect(next).toBeVisible();
          await expect(dialog).toBeHidden();
          await p.pause("result");
          await p.click(next);
          await expect(count).toHaveText("2 / 12");
          await p.click(next);
          await expect(count).toHaveText("3 / 12");
        },
        { seed: 32, touch: true },
      );
    },
    { seed: 31 },
  );
  await phone.context().close();

  await encode(
    sideBySideArgs(screen, phoneClip, join(RAW, "present.webm"), {
      delayRight: (phoneStarted - screenStarted) / 1000,
    }),
  );
});

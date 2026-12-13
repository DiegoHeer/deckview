import { type Browser, expect, test } from "@playwright/test";
import { card } from "../lib/app";
import { LINK_NAME, TITLE } from "../lib/files";
import { APP, PEOPLE, type Person } from "../lib/people";
import { recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

// Seconds on each slide. Both linger on slide 3, the numbers slide.
const SAM = [4, 5, 20, 6, 3, 4, 8, 4, 3, 5, 9, 4];
const PRIYA = [3, 4, 16, 5, 3, 3, 6, 3];

/** A real visit to the public link, off camera: the times are measured, not made up. */
async function visit(browser: Browser, person: Person, seconds: number[]) {
  const context = await browser.newContext({
    baseURL: APP,
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  await page.goto(`/s/${LINK_NAME}`);
  await page.getByLabel("Your email").fill(person.email);
  await page.getByRole("button", { name: "View deck" }).click();
  const count = page.locator(".vcount");
  await expect(count).toHaveText("1 / 12");
  for (const [i, s] of seconds.entries()) {
    await page.waitForTimeout(s * 1000);
    if (i < seconds.length - 1) {
      await page.keyboard.press("ArrowRight");
      await expect(count).toHaveText(`${i + 2} / 12`);
    }
  }
  await page.close({ runBeforeUnload: true });
  await context.close();
}

// The views clip: who opened the link, and how long each slide held them.
test("views: who read the deck, slide by slide", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await Promise.all([
    visit(browser, PEOPLE.sam, SAM),
    visit(browser, PEOPLE.priya, PRIYA),
  ]);
  await signInAs(page, PEOPLE.maya);

  await recordClip(
    page,
    "views",
    async (h) => {
      await page.waitForTimeout(600);
      await h.click(
        card(page, TITLE.html).getByRole("link", { name: /new view/ }),
      );
      await expect(
        page.getByRole("heading", { name: `${TITLE.html} · Analytics` }),
      ).toBeVisible();
      await h.pause("result");
      const sam = page.getByRole("button", {
        name: new RegExp(PEOPLE.sam.email),
      });
      await h.click(sam);
      const bars = page.locator("table li");
      await expect(bars.first()).toContainText(/\d:\d\d/);
      await h.pause("look");
      await h.scrollTo(bars.last());
      await h.pause("result");
      await h.hold();
    },
    { seed: 81 },
  );
});

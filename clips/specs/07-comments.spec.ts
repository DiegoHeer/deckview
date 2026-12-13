import { join } from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { card } from "../lib/app";
import { concatArgs, encode } from "../lib/encode";
import { LINK_NAME, TITLE } from "../lib/files";
import { APP, PEOPLE } from "../lib/people";
import { RAW, recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

const QUESTION = "Can this go live a week earlier?";
const ANSWER = "Yes, with sign-off by 12 March.";

const panelOn = (page: Page) =>
  page.getByRole("complementary", { name: "Comments" });

async function allowComments(owner: Page) {
  await card(owner, TITLE.html).getByRole("button", { name: "Share" }).click();
  const dialog = owner.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Public link" }).click();
  for (const name of [/^Ask for email/, /^Allow comments/]) {
    const option = dialog.getByRole("switch", { name });
    if ((await option.getAttribute("aria-checked")) !== "true") {
      await option.click();
    }
    await expect(option).toHaveAttribute("aria-checked", "true");
  }
  await dialog.getByRole("button", { name: "Done" }).click();
}

// A box around the "Launch and tune" bar, with some room on each side, in page pixels.
async function launchBox(page: Page) {
  const bar = page.frameLocator(".stage iframe").locator(".track i.hot");
  const box = await bar.boundingBox();
  if (!box) throw new Error("the launch bar is not visible");
  return {
    from: { x: box.x - 24, y: box.y - 14 },
    to: { x: box.x + box.width + 24, y: box.y + box.height + 14 },
  };
}

async function guestPage(browser: Browser) {
  const context = await browser.newContext({
    baseURL: APP,
    ignoreHTTPSErrors: true,
  });
  return context.newPage();
}

// The comments clip: on slide 7 of the public link, Sam boxes the launch bar and asks about it; Maya answers.
test("comments: a client asks on a slide, the team answers", async ({
  page,
  browser,
}) => {
  await signInAs(page, PEOPLE.maya);
  await allowComments(page);
  const deckPath = await card(page, TITLE.html)
    .getByRole("link", { name: TITLE.html })
    .first()
    .getAttribute("href");

  const sam = await guestPage(browser);
  await sam.goto(`/s/${LINK_NAME}`);
  const guest = await recordClip(
    sam,
    "parts/comments-guest",
    async (h) => {
      await h.type(sam.getByLabel("Your email"), PEOPLE.sam.email);
      await h.click(sam.getByRole("button", { name: "View deck" }));
      const count = sam.locator(".vcount");
      await expect(count).toHaveText("1 / 12");
      await h.pause("look");
      await h.nextSlides(6);
      await expect(count).toHaveText("7 / 12");
      await sam.keyboard.press("c");
      await expect(panelOn(sam)).toBeVisible();
      const { from, to } = await launchBox(sam);
      await h.drag(sam.locator(".pins.placing"), from, to);
      const box = sam.getByRole("dialog", { name: "New comment" });
      await h.type(box.getByPlaceholder("Write a comment…"), QUESTION);
      await h.click(box.getByRole("button", { name: "Post", exact: true }));
      await expect(panelOn(sam).getByText(QUESTION)).toBeVisible();
    },
    { seed: 71 },
  );
  await sam.context().close();

  await page.goto(`${deckPath}?slide=7`);
  await expect(page.locator(".vcount")).toHaveText("7 / 12");
  const team = await recordClip(
    page,
    "parts/comments-team",
    async (h) => {
      await h.pause("look");
      await page.keyboard.press("c");
      const panel = panelOn(page);
      await expect(panel.getByText(QUESTION)).toBeVisible();
      await h.click(panel.getByRole("button", { name: "Reply", exact: true }));
      await h.type(panel.getByPlaceholder("Write a reply…"), ANSWER);
      await h.click(panel.getByRole("button", { name: "Reply", exact: true }));
      await expect(panel.getByText(ANSWER)).toBeVisible();
    },
    { seed: 72 },
  );

  await encode(concatArgs(guest, team, join(RAW, "comments.webm")));
});

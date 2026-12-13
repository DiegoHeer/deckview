import { expect, test } from "@playwright/test";
import { card } from "../lib/app";
import { TITLE } from "../lib/files";
import { APP, PEOPLE } from "../lib/people";
import { recordClip } from "../lib/record";
import { invite, signInAs } from "../lib/session";

// The team clip: share the deck with Jonas, who may upload versions.
test("team: share with a teammate who can upload versions", async ({
  page,
  browser,
}) => {
  await signInAs(page, PEOPLE.maya);
  await invite(page, PEOPLE.jonas);
  const jonas = await (
    await browser.newContext({ baseURL: APP, ignoreHTTPSErrors: true })
  ).newPage();
  await signInAs(jonas, PEOPLE.jonas);
  await jonas.context().close();
  await page.goto("/");

  await recordClip(
    page,
    "team",
    async (h) => {
      await page.waitForTimeout(600);
      await h.click(
        card(page, TITLE.html).getByRole("button", { name: "Share" }),
      );
      const dialog = page.getByRole("dialog");
      await h.click(dialog.getByRole("tab", { name: "Team" }));
      await h.type(dialog.getByLabel("Add teammate"), "jonas");
      const option = dialog.getByRole("option", {
        name: new RegExp(PEOPLE.jonas.name),
      });
      await h.click(option);
      await expect(page.getByRole("status")).toHaveText(/^Shared with /);
      const access = dialog.getByLabel(/^Access for /);
      await h.click(access);
      await access.selectOption("upload");
      await expect(page.getByRole("status")).toHaveText("Access changed");
    },
    { seed: 51 },
  );
});

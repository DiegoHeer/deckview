import { expect, test } from "@playwright/test";
import { card } from "../lib/app";
import { TITLE } from "../lib/files";
import { PEOPLE } from "../lib/people";
import { recordClip } from "../lib/record";
import { signInAs } from "../lib/session";

// The share clip: a public link with options, then Copy.
test("share: a public link with options", async ({ page }) => {
  await signInAs(page, PEOPLE.maya);
  await recordClip(
    page,
    "share",
    async (h) => {
      await page.waitForTimeout(600);
      await h.click(
        card(page, TITLE.pptx).getByRole("button", { name: "Share" }),
      );
      const dialog = page.getByRole("dialog");
      await h.click(dialog.getByRole("button", { name: "Create public link" }));
      for (const name of [/^Ask for email/, /^Allow download/, /^Expires/]) {
        const option = dialog.getByRole("switch", { name });
        await h.click(option);
        await expect(option).toHaveAttribute("aria-checked", "true");
      }
      await h.click(dialog.getByRole("button", { name: "Copy", exact: true }));
      await expect(dialog.getByText("Copied")).toBeVisible();
    },
    { seed: 41 },
  );
});

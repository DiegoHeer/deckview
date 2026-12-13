import type { Page } from "@playwright/test";
import { signIn } from "../../e2e/helpers";
import type { Person } from "./people";

/** Signs a person in off camera; the first one is the admin and skips the invite step. */
export async function signInAs(page: Page, person: Person) {
  await signIn(page, person.email);
  const skip = page.getByRole("link", { name: "Skip" });
  if (await skip.isVisible()) {
    await skip.click();
    await page.waitForURL((url) => url.pathname === "/");
  }
}

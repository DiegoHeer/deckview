import type { Page } from "@playwright/test";
import { signIn } from "../../e2e/helpers";
import type { Person } from "./people";

/** Signs a person in off camera; the first one is the admin and skips the invite step. */
export async function signInAs(page: Page, person: Person) {
  await signIn(page, person.email);
  const skip = page.getByRole("link", { name: "Skip" });
  const decks = page.getByRole("heading", { name: "Your decks" });
  await decks.or(skip).first().waitFor();
  if (await skip.isVisible()) {
    await skip.click();
    await decks.waitFor();
  }
}

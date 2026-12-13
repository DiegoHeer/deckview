import type { Browser, Page } from "@playwright/test";
import { APP } from "./people";

export const card = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true });

// Dropped here, a file makes a new deck: the heading is not on any card.
export const deckList = (page: Page) =>
  page.getByRole("heading", { name: "Your decks" });

/** A phone-size page with touch, in the same browser, so it reaches the demo address. */
export async function phonePage(browser: Browser) {
  const context = await browser.newContext({
    baseURL: APP,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    ignoreHTTPSErrors: true,
    colorScheme: "dark",
  });
  return context.newPage();
}

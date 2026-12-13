import type { Browser, Page } from "@playwright/test";
import { APP } from "./people";

/** The meeting-room screen: a signed-out 1280×720 page in the same browser. */
export async function tvPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: APP,
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
    colorScheme: "dark",
  });
  return context.newPage();
}

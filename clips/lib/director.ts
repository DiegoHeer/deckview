import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "@playwright/test";
import type { MainManifest } from "./manifest";
import { recordClip } from "./record";

const PAGE = join(process.cwd(), "clips/compose/director.html");

type DirectorWindow = Window & {
  MANIFEST?: MainManifest;
  __ready?: boolean;
  __done?: boolean;
  __error?: string;
  play?: () => Promise<void>;
};

/** Plays the three main-clip parts on the director page and records it as raw/main.webm. */
export async function directMain(
  browser: Browser,
  manifest: MainManifest,
): Promise<string> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const asUrl = (file: string) => pathToFileURL(file).href;
  const files: MainManifest = {
    ...manifest,
    laptop: { file: asUrl(manifest.laptop.file) },
    tv: { ...manifest.tv, file: asUrl(manifest.tv.file) },
    phone: { ...manifest.phone, file: asUrl(manifest.phone.file) },
  };
  await page.addInitScript((m) => {
    (window as DirectorWindow).MANIFEST = m;
  }, files);
  await page.goto(asUrl(PAGE));
  await page.waitForFunction(() => {
    const w = window as DirectorWindow;
    return w.__ready || w.__error;
  });
  await failOnError(page);

  // The director draws its own frames and labels.
  const path = await recordClip(
    page,
    "main",
    async () => {
      await page.evaluate(() => (window as DirectorWindow).play?.());
      await failOnError(page);
    },
    { bare: true },
  );
  await context.close();
  return path;
}

async function failOnError(page: Page) {
  const error = await page.evaluate(() => (window as DirectorWindow).__error);
  if (error) throw new Error(`director: ${error}`);
}

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Page } from "@playwright/test";
import { type Human, makeHuman } from "./human";

export const OUT = join(process.cwd(), "clips/out");
export const RAW = join(OUT, "raw");
const SIZE = { width: 1280, height: 720 };

/** Records `run` as clips/out/raw/<name>.webm, with a gliding pointer and no text labels. */
export async function recordClip(
  page: Page,
  name: string,
  run: (h: Human) => Promise<void>,
  opts: { seed?: number } = {},
): Promise<string> {
  const path = join(RAW, `${name}.webm`);
  mkdirSync(dirname(path), { recursive: true });
  const human = makeHuman(page, opts.seed ?? 1);
  await page.screencast.start({
    path,
    size: page.viewportSize() ?? SIZE,
    fps: 30,
  });
  await page.screencast.showActions({
    cursor: "pointer",
    duration: 750,
    style: { title: "display:none" },
  });
  try {
    await run(human);
    await human.hold();
  } finally {
    await page.screencast.hideActions();
    await page.screencast.stop();
  }
  return path;
}

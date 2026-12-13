import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Page } from "@playwright/test";
import { type Human, makeHuman } from "./human";

export const OUT = join(process.cwd(), "clips/out");
export const RAW = join(OUT, "raw");
const SIZE = { width: 1280, height: 720 };
const TOUCH_DOT =
  "width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.7)";

/** Records `run` as clips/out/raw/<name>.webm, with a gliding pointer and no text labels. */
export async function recordClip(
  page: Page,
  name: string,
  run: (h: Human) => Promise<void>,
  opts: { seed?: number; touch?: boolean } = {},
): Promise<string> {
  const path = join(RAW, `${name}.webm`);
  mkdirSync(dirname(path), { recursive: true });
  const human = makeHuman(page, opts.seed ?? 1);
  await page.screencast.start({
    path,
    size: page.viewportSize() ?? SIZE,
    fps: 30,
  });
  // On a phone, a soft dot where the finger lands instead of a mouse pointer.
  await page.screencast.showActions({
    cursor: opts.touch ? "none" : "pointer",
    duration: 750,
    style: {
      title: "display:none",
      ...(opts.touch ? { point: TOUCH_DOT } : {}),
    },
  });
  let done = false;
  try {
    await run(human);
    await human.hold();
    done = true;
  } finally {
    await page.screencast.hideActions();
    await page.screencast.stop();
    // A half clip must never be encoded over the good one in the docs.
    if (!done) rmSync(path, { force: true });
  }
  return path;
}

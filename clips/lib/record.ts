import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Page } from "@playwright/test";
import { type Human, makeHuman } from "./human";
import { installPointer } from "./pointer";

export const OUT = join(process.cwd(), "clips/out");
export const RAW = join(OUT, "raw");
const SIZE = { width: 1280, height: 720 };
const TOUCH_DOT =
  "width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.7)";

type RecordOptions = {
  seed?: number;
  touch?: boolean;
  brisk?: boolean;
  // The page draws its own pointer and end hold (the main-clip director).
  bare?: boolean;
};

/** Records `run` as clips/out/raw/<name>.webm; see recordTimed. */
export async function recordClip(
  page: Page,
  name: string,
  run: (h: Human) => Promise<void>,
  opts: RecordOptions = {},
): Promise<string> {
  return (await recordTimed(page, name, (h) => run(h), opts)).path;
}

/**
 * Records `run` as clips/out/raw/<name>.webm. A desktop page draws its own pointer
 * (pointer.ts); a phone shows a soft dot where the finger lands. `at()` gives the
 * seconds since the recording started; startedAt is that start on Date.now()'s clock,
 * so recordings made together can be lined up.
 */
export async function recordTimed(
  page: Page,
  name: string,
  run: (h: Human, at: () => number) => Promise<void>,
  opts: RecordOptions = {},
): Promise<{ path: string; startedAt: number }> {
  const path = join(RAW, `${name}.webm`);
  mkdirSync(dirname(path), { recursive: true });
  const human = makeHuman(page, opts.seed ?? 1, opts);
  if (!opts.touch && !opts.bare) await installPointer(page);
  await page.screencast.start({
    path,
    size: page.viewportSize() ?? SIZE,
    fps: 30,
  });
  // The video's first frame: every mark and cut counts from here.
  const startedAt = Date.now();
  const at = () => (Date.now() - startedAt) / 1000;
  // Only on a phone: Playwright's action overlay waits about 0.75 s on every action.
  if (opts.touch) {
    await page.screencast.showActions({
      cursor: "none",
      duration: 750,
      style: { title: "display:none", point: TOUCH_DOT },
    });
  }
  let done = false;
  try {
    await run(human, at);
    if (!opts.bare) await human.hold();
    done = true;
  } finally {
    if (opts.touch) await page.screencast.hideActions();
    await page.screencast.stop();
    // A half clip must never be encoded over the good one in the docs.
    if (!done) rmSync(path, { force: true });
  }
  return { path, startedAt };
}

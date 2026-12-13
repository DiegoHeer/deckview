import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { type Point, planMove } from "./pointer-path";
import { between, mulberry32 } from "./rng";

// Timing from studies of real screen recordings: a short look before a click,
// a beat to see the result, uneven typing with longer gaps at word breaks.
const LOOK = [500, 800] as const;
const RESULT = [600, 800] as const;
// Someone who knows the app: the main clip tells a whole story in about 25 s.
const BRISK = [300, 450] as const;
const KEY = [60, 140] as const;
const BREAK = [150, 300] as const;
const ENTER = [300, 500] as const;
const HOLD = [1000, 1500] as const;
const SCROLL_SETTLE = 700;
const FLIP = 280;
const PRESS = [120, 260] as const;
// How far from a target's centre a click may land, as a share of its size.
const AIM = 0.15;

/** One delay in ms per character; a trailing "\n" is the Enter press. */
export function typingDelays(text: string, rng: () => number): number[] {
  return [...text].map((ch, i) => {
    if (ch === "\n" && i === text.length - 1) return between(rng, ...ENTER);
    const key = between(rng, ...KEY);
    return /[\s.,;:!?@-]/.test(ch) ? key + between(rng, ...BREAK) : key;
  });
}

export type Human = {
  moveTo(point: Point): Promise<void>;
  click(target: Locator): Promise<void>;
  type(
    target: Locator,
    text: string,
    opts?: { replace?: boolean },
  ): Promise<void>;
  swipeLeft(): Promise<void>;
  nextSlides(count: number): Promise<void>;
  drag(target: Locator, from: Point, to: Point): Promise<void>;
  drop(files: string[], target: Locator): Promise<void>;
  scrollTo(target: Locator): Promise<void>;
  pause(kind: "look" | "result"): Promise<void>;
  hold(): Promise<void>;
};

const MIME: Record<string, string> = {
  html: "text/html",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  pdf: "application/pdf",
};

type DvWindow = {
  __dvWhere(): Point | null;
  __dvPoint(x: number, y: number): void;
  __dvPress(): void;
  __dvCarry(label: string | null): void;
};

/**
 * Seeded human actions. On a desktop the mouse moves along planned hand-like paths and
 * the page draws the pointer (see pointer.ts); with touch, Playwright clicks and its
 * action overlay shows a finger dot.
 */
export function makeHuman(
  page: Page,
  seed: number,
  opts: { touch?: boolean; brisk?: boolean } = {},
): Human {
  const rng = mulberry32(seed);
  const wait = (range: readonly [number, number]) =>
    page.waitForTimeout(between(rng, ...range));

  const pause = (kind: "look" | "result") =>
    wait(opts.brisk ? BRISK : kind === "look" ? LOOK : RESULT);

  const size = () => page.viewportSize() ?? { width: 1280, height: 720 };
  let pos: Point | null = null;

  // A page that is loading has no pointer to draw yet; the next page restores it.
  const quiet = (drawing: Promise<void>) => drawing.catch(() => {});
  const show = (p: Point) =>
    quiet(
      page.evaluate(
        ([x, y]) => (window as unknown as DvWindow).__dvPoint(x, y),
        [p.x, p.y],
      ),
    );
  const carry = (label: string | null) =>
    quiet(
      page.evaluate((l) => (window as unknown as DvWindow).__dvCarry(l), label),
    );

  // The first move of a page that never showed the pointer comes in from the bottom edge.
  const where = async () => {
    if (opts.touch) throw new Error("mouse moves are for desktop clips only");
    pos ??= await page.evaluate(() =>
      (window as unknown as DvWindow).__dvWhere(),
    );
    pos ??= { x: Math.round(size().width * 0.6), y: size().height + 12 };
    return pos;
  };

  const moveTo = async (point: Point) => {
    const { points, stepMs } = planMove(await where(), point, rng);
    const start = Date.now();
    for (const [i, p] of points.entries()) {
      await page.mouse.move(p.x, p.y);
      await show(p);
      const late = Date.now() - start - (i + 1) * stepMs;
      if (late < 0) await page.waitForTimeout(-late);
    }
    pos = point;
  };

  // A spot near the middle of the target's visible part, never the exact centre. The
  // trial click runs Playwright's checks (visible, enabled, not covered) and clicks nothing.
  const aim = async (target: Locator): Promise<Point> => {
    await target.click({ trial: true });
    const box = await target.boundingBox();
    if (!box) throw new Error("click target is not visible");
    const { width, height } = size();
    const spot = (start: number, length: number, screen: number) => {
      const lo = Math.max(start, 8);
      const hi = Math.min(start + length, screen - 8);
      const share = 0.5 + (rng() * 2 - 1) * AIM;
      return Math.round(lo + (hi - lo) * share);
    };
    return {
      x: spot(box.x, box.width, width),
      y: spot(box.y, box.height, height),
    };
  };

  const press = async () => {
    await wait(PRESS);
    await quiet(
      page.evaluate(() => (window as unknown as DvWindow).__dvPress()),
    );
    await page.mouse.down();
  };

  const click = async (target: Locator) => {
    await pause("look");
    if (opts.touch) {
      await target.click();
    } else {
      await moveTo(await aim(target));
      await press();
      await page.mouse.up();
    }
    await pause("result");
  };

  const type = async (
    target: Locator,
    text: string,
    opts: { replace?: boolean } = {},
  ) => {
    await click(target);
    if (opts.replace) {
      await target.evaluate((el) => (el as HTMLInputElement).select());
      await pause("look");
    }
    // Keys go through CDP: each Playwright key press would wait for the action highlight.
    const cdp = await page.context().newCDPSession(page);
    const delays = typingDelays(text, rng);
    for (const [i, ch] of [...text].entries()) {
      await page.waitForTimeout(delays[i]);
      if (ch === "\n") await page.keyboard.press("Enter");
      else await cdp.send("Input.insertText", { text: ch });
    }
    await cdp.detach();
  };

  // A real drag from the desktop cannot be scripted, so the drop events carry real
  // files, and the drawn pointer carries a card of the first one in from the corner.
  const drop = async (files: string[], target: Locator) => {
    const payload = files.map((path) => {
      const name = basename(path);
      const ext = name.split(".").pop() ?? "";
      return {
        name,
        type: MIME[ext] ?? "",
        data: readFileSync(path).toString("base64"),
      };
    });
    const dataTransfer = await page.evaluateHandle((list) => {
      const dt = new DataTransfer();
      for (const f of list) {
        const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
        dt.items.add(new File([bytes], f.name, { type: f.type }));
      }
      return dt;
    }, payload);
    const spot = await aim(target);
    const { width, height } = size();
    pos = { x: width + 20, y: height + 20 };
    await show(pos);
    await carry(payload[0].name);
    await moveTo(spot);
    for (const event of ["dragenter", "dragover"]) {
      await target.dispatchEvent(event, { dataTransfer });
    }
    await pause("look");
    await target.dispatchEvent("drop", { dataTransfer });
    await carry(null);
    await pause("result");
  };

  const scrollTo = async (target: Locator) => {
    await target.evaluate((el) =>
      el.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    await page.waitForTimeout(SCROLL_SETTLE);
  };

  // Arrow Right through CDP: a Playwright key press waits for the action highlight, and
  // a key press shows nothing on screen anyway.
  const nextSlides = async (count: number) => {
    const cdp = await page.context().newCDPSession(page);
    const key = {
      key: "ArrowRight",
      code: "ArrowRight",
      windowsVirtualKeyCode: 39,
    };
    for (let i = 0; i < count; i++) {
      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...key });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
      await page.waitForTimeout(FLIP);
    }
    await cdp.detach();
  };

  // A thumb swipe from right to left across the middle of the screen, as real touch
  // events, so the deck under the finger gets them.
  const swipeLeft = async () => {
    const { width, height } = page.viewportSize() ?? {
      width: 390,
      height: 844,
    };
    const cdp = await page.context().newCDPSession(page);
    const y = Math.round(height * 0.45);
    const point = (x: number) => [{ x: Math.round(x), y }];
    await pause("look");
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: point(width * 0.8),
    });
    for (let step = 1; step <= 8; step++) {
      await page.waitForTimeout(18);
      const x = width * (0.8 - (0.55 * step) / 8);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point(x),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
    await pause("result");
  };

  // Press on `target` at `from`, draw to `to`, let go. Points are page pixels.
  const drag = async (target: Locator, from: Point, to: Point) => {
    await target.scrollIntoViewIfNeeded();
    await moveTo(from);
    await pause("look");
    await press();
    await moveTo(to);
    await page.mouse.up();
    await pause("result");
  };

  return {
    moveTo,
    click,
    drag,
    type,
    drop,
    scrollTo,
    swipeLeft,
    nextSlides,
    pause,
    hold: () => wait(HOLD),
  };
}

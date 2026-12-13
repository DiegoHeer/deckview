import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { between, mulberry32 } from "./rng";

// Timing from studies of real screen recordings: a short look before a click,
// a beat to see the result, uneven typing with longer gaps at word breaks.
const LOOK = [500, 800] as const;
const RESULT = [600, 800] as const;
const KEY = [60, 140] as const;
const BREAK = [150, 300] as const;
const ENTER = [300, 500] as const;
const HOLD = [1000, 1500] as const;
const SCROLL_SETTLE = 700;
const FLIP = 280;

/** One delay in ms per character; a trailing "\n" is the Enter press. */
export function typingDelays(text: string, rng: () => number): number[] {
  return [...text].map((ch, i) => {
    if (ch === "\n" && i === text.length - 1) return between(rng, ...ENTER);
    const key = between(rng, ...KEY);
    return /[\s.,;:!?@-]/.test(ch) ? key + between(rng, ...BREAK) : key;
  });
}

type Point = { x: number; y: number };

const easeInOut = (t: number) =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

/** The pointer positions of a drag, after `from`: slow to start and stop, like a hand. */
export function dragPath(from: Point, to: Point, steps: number): Point[] {
  return Array.from({ length: steps }, (_, i) => {
    const t = easeInOut((i + 1) / steps);
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  });
}

export type Human = {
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

export function makeHuman(page: Page, seed: number): Human {
  const rng = mulberry32(seed);
  const wait = (range: readonly [number, number]) =>
    page.waitForTimeout(between(rng, ...range));

  const pause = (kind: "look" | "result") =>
    wait(kind === "look" ? LOOK : RESULT);

  // A rest, then the click: showActions glides the pointer to the target.
  const click = async (target: Locator) => {
    await pause("look");
    await target.click();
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

  // A real drag from the desktop cannot be scripted, so the drop events carry real files.
  const drop = async (files: string[], target: Locator) => {
    await target.hover();
    await pause("look");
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
    for (const event of ["dragenter", "dragover"]) {
      await target.dispatchEvent(event, { dataTransfer });
    }
    await pause("look");
    await target.dispatchEvent("drop", { dataTransfer });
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

  // Press on `target`, draw to `to`, let go. Points are page pixels. The recorder glides
  // the pointer for about 0.75 s on each mouse action, so a few moves look smooth and
  // more only slow the clip down.
  const drag = async (target: Locator, from: Point, to: Point) => {
    const box = await target.boundingBox();
    if (!box) throw new Error("drag target is not visible");
    await target.hover({ position: { x: from.x - box.x, y: from.y - box.y } });
    await pause("look");
    await page.mouse.down();
    for (const point of dragPath(from, to, 3)) {
      await page.mouse.move(point.x, point.y);
    }
    await page.mouse.up();
    await pause("result");
  };

  return {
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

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

/** One delay in ms per character; a trailing "\n" is the Enter press. */
export function typingDelays(text: string, rng: () => number): number[] {
  return [...text].map((ch, i) => {
    if (ch === "\n" && i === text.length - 1) return between(rng, ...ENTER);
    const key = between(rng, ...KEY);
    return /[\s.,;:!?@-]/.test(ch) ? key + between(rng, ...BREAK) : key;
  });
}

export type Human = {
  click(target: Locator): Promise<void>;
  type(target: Locator, text: string): Promise<void>;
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

  // The pointer glides to the target first, rests, then clicks.
  const click = async (target: Locator) => {
    await target.hover();
    await pause("look");
    await target.click();
    await pause("result");
  };

  const type = async (target: Locator, text: string) => {
    await click(target);
    const delays = typingDelays(text, rng);
    for (const [i, ch] of [...text].entries()) {
      await page.waitForTimeout(delays[i]);
      if (ch === "\n") await page.keyboard.press("Enter");
      else await page.keyboard.type(ch);
    }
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

  return { click, type, drop, scrollTo, pause, hold: () => wait(HOLD) };
}

import { mkdirSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { expect, test } from "@playwright/test";
import { overBudget } from "../lib/budget";
import { encode, webpArgs } from "../lib/encode";
import { RAW } from "../lib/record";

// Runs after the clip specs (file order): every recording becomes a WebP in the docs.
const CLIPS = join(process.cwd(), "docs/public/clips");
// The main clip is one composed 1280-wide scene; present shows two screens side by side.
const WIDTH: Record<string, number> = { main: 1280, present: 1100 };

const webms = (dir: string) =>
  readdirSync(dir).filter((f) => f.endsWith(".webm"));

test("encode the clips and keep them within budget", async () => {
  mkdirSync(CLIPS, { recursive: true });
  for (const file of webms(RAW)) {
    const name = basename(file, ".webm");
    const width = WIDTH[name] ?? 960;
    await encode(
      webpArgs(join(RAW, file), join(CLIPS, `${name}.webp`), {
        fps: 15,
        width,
        quality: 70,
      }),
    );
  }

  const sizes = Object.fromEntries(
    readdirSync(CLIPS)
      .filter((f) => f.endsWith(".webp"))
      .map((f) => [basename(f, ".webp"), statSync(join(CLIPS, f)).size]),
  );
  console.log(sizes);
  expect(overBudget(sizes)).toEqual([]);
});

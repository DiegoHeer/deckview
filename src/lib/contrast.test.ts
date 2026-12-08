import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");

// [light, dark] value of a token in :root, e.g. --ok: light-dark(#a, #b).
function token(name: string): [string, string] {
  const m = css.match(
    new RegExp(`--${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\)`),
  );
  if (!m) throw new Error(`no token --${name}`);
  return [m[1], m[2]];
}

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for a colour on itself", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#71717a", "#71717a")).toBeCloseTo(1, 5);
  });

  it("does not depend on the order", () => {
    expect(contrastRatio("#ffffff", "#2563eb")).toBeCloseTo(
      contrastRatio("#2563eb", "#ffffff"),
      5,
    );
  });
});

describe("text colours meet WCAG AA (4.5:1)", () => {
  const pairs: [string, string][] = [
    ["ok", "bg"],
    ["ok", "oks"],
    ["mu", "bg"],
    ["mu", "sf2"],
    ["warn", "warns"],
  ];
  for (const [fg, bg] of pairs) {
    for (const [mode, i] of [
      ["light", 0],
      ["dark", 1],
    ] as const) {
      it(`--${fg} on --${bg} in ${mode} mode`, () => {
        expect(
          contrastRatio(token(fg)[i], token(bg)[i]),
        ).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

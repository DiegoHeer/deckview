import { describe, expect, it } from "vitest";
import { dragPath, typingDelays } from "./human";
import { mulberry32 } from "./rng";

describe("typingDelays", () => {
  it("gives one delay per key, longer at word breaks", () => {
    const delays = typingDelays("ab cd", mulberry32(1));
    expect(delays).toHaveLength(5);
    for (const i of [0, 1, 3, 4]) {
      expect(delays[i]).toBeGreaterThanOrEqual(60);
      expect(delays[i]).toBeLessThanOrEqual(140);
    }
    expect(delays[2]).toBeGreaterThanOrEqual(210);
    expect(delays[2]).toBeLessThanOrEqual(440);
  });

  it("waits a little longer before Enter", () => {
    const delays = typingDelays("ok\n", mulberry32(2));
    expect(delays).toHaveLength(3);
    expect(delays[2]).toBeGreaterThanOrEqual(300);
    expect(delays[2]).toBeLessThanOrEqual(500);
  });

  it("is the same for the same seed", () => {
    const text = "Could launch move up a week?";
    expect(typingDelays(text, mulberry32(7))).toEqual(
      typingDelays(text, mulberry32(7)),
    );
    expect(typingDelays(text, mulberry32(7))).not.toEqual(
      typingDelays(text, mulberry32(8)),
    );
  });
});

describe("dragPath", () => {
  const from = { x: 100, y: 200 };
  const to = { x: 300, y: 300 };

  it("ends on the target, one point per step", () => {
    const path = dragPath(from, to, 10);
    expect(path).toHaveLength(10);
    expect(path.at(-1)).toEqual(to);
  });

  it("moves slowly at the start and the end, fast in the middle", () => {
    const path = [from, ...dragPath(from, to, 10)];
    const stepX = (i: number) => path[i + 1].x - path[i].x;
    expect(stepX(0)).toBeLessThan(stepX(4));
    expect(stepX(9)).toBeLessThan(stepX(4));
  });
});

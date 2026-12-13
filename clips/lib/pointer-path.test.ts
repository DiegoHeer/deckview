import { describe, expect, it } from "vitest";
import { planMove } from "./pointer-path";
import { mulberry32 } from "./rng";

describe("planMove", () => {
  const from = { x: 100, y: 100 };

  it("ends exactly on the target", () => {
    const { points } = planMove(from, { x: 700, y: 400 }, mulberry32(1));
    expect(points.at(-1)).toEqual({ x: 700, y: 400 });
  });

  it("takes longer for a longer move", () => {
    const short = planMove(from, { x: 160, y: 100 }, mulberry32(2)).points;
    const long = planMove(from, { x: 1100, y: 600 }, mulberry32(2)).points;
    expect(long.length).toBeGreaterThan(short.length);
  });

  it("starts and lands slowly, fast in the middle", () => {
    const { points } = planMove(from, { x: 900, y: 100 }, mulberry32(3));
    const step = (i: number) =>
      Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    const mid = Math.floor(points.length / 3);
    expect(step(0)).toBeLessThan(step(mid));
  });

  it("overshoots by at most 10 px and settles back", () => {
    const to = { x: 900, y: 100 };
    const { points } = planMove(from, to, mulberry32(4));
    const past = Math.max(...points.map((p) => p.x - to.x));
    expect(past).toBeGreaterThan(0);
    expect(past).toBeLessThanOrEqual(10.01);
  });

  it("is the same for the same seed", () => {
    const to = { x: 500, y: 300 };
    expect(planMove(from, to, mulberry32(9))).toEqual(
      planMove(from, to, mulberry32(9)),
    );
  });

  it("does not move for a tiny distance", () => {
    expect(planMove(from, { x: 101, y: 100 }, mulberry32(5)).points).toEqual([
      { x: 101, y: 100 },
    ]);
  });
});

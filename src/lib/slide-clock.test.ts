import { beforeEach, describe, expect, it } from "vitest";
import { createSlideClock, STRETCH_CAP_MS } from "./slide-clock";

type Part = { version: number; slide: { key: string }; ms: number };

let time = 0;
let parts: Part[];
let clock: ReturnType<typeof createSlideClock>;
const A = { key: "0", index: 0 };
const B = { key: "1", index: 1 };
const at = (t: number) => {
  time = t;
};
const total = () => parts.reduce((sum, p) => sum + p.ms, 0);

beforeEach(() => {
  time = 0;
  parts = [];
  clock = createSlideClock(
    (part) => parts.push(part),
    () => time,
  );
});

describe("slide clock", () => {
  it("sends the time on a slide when the next slide shows", () => {
    clock.show(A, 1);
    at(5000);
    clock.show(B, 1);
    expect(parts).toEqual([{ version: 1, slide: A, ms: 5000 }]);
  });

  it("stops the clock while hidden", () => {
    clock.show(A, 1);
    at(3000);
    clock.hide();
    at(3_600_000);
    clock.unhide();
    at(3_604_000);
    clock.flush();
    expect(total()).toBe(7000);
  });

  it("caps one stretch at two minutes, across heartbeats", () => {
    clock.show(A, 1);
    for (const t of [30_000, 60_000, 90_000, 120_000, 150_000, 600_000]) {
      at(t);
      clock.flush();
    }
    expect(total()).toBe(STRETCH_CAP_MS);
  });

  it("starts a new stretch when the version changes", () => {
    clock.show(A, 1);
    at(4000);
    clock.show(A, 2);
    expect(parts).toEqual([{ version: 1, slide: A, ms: 4000 }]);
    at(6000);
    clock.flush();
    expect(parts[1]).toEqual({ version: 2, slide: A, ms: 2000 });
  });

  it("keeps the stretch when the same slide shows again", () => {
    clock.show(A, 1);
    at(2000);
    clock.show(A, 1);
    at(3000);
    clock.flush();
    expect(total()).toBe(3000);
  });

  it("sends nothing before any slide is shown", () => {
    at(5000);
    clock.flush();
    clock.hide();
    expect(parts).toEqual([]);
  });

  it("stops after a null slide", () => {
    clock.show(A, 1);
    at(1000);
    clock.show(null, 1);
    at(9000);
    clock.flush();
    expect(total()).toBe(1000);
  });
});

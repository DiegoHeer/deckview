import { describe, expect, it } from "vitest";
import type { ThreadView } from "@/db/comments";
import {
  groupBySlide,
  openCount,
  threadsOnSlide,
  visibleThreads,
} from "./view-state";

function thread(over: Partial<ThreadView>): ThreadView {
  return {
    id: "t",
    number: 1,
    slideKey: "a",
    slideIndex: 0,
    resolved: false,
    replies: [],
    ...over,
  } as ThreadView;
}

const open = thread({ id: "open", slideKey: "a", slideIndex: 0 });
const done = thread({
  id: "done",
  slideKey: "a",
  slideIndex: 0,
  resolved: true,
});
const other = thread({ id: "other", slideKey: "b", slideIndex: 1 });

describe("visibleThreads", () => {
  it("hides resolved threads unless asked", () => {
    expect(visibleThreads([open, done], false)).toEqual([open]);
    expect(visibleThreads([open, done], true)).toEqual([open, done]);
  });
});

describe("threadsOnSlide", () => {
  it("keeps only the slide's threads", () => {
    expect(threadsOnSlide([open, done, other], "a", true)).toEqual([
      open,
      done,
    ]);
  });

  it("hides resolved threads unless asked", () => {
    expect(threadsOnSlide([open, done, other], "a", false)).toEqual([open]);
  });

  it("returns nothing without a slide key", () => {
    expect(threadsOnSlide([open], null, true)).toEqual([]);
  });
});

describe("openCount", () => {
  it("counts unresolved threads only", () => {
    expect(openCount([open, done, other])).toBe(2);
  });
});

describe("groupBySlide", () => {
  it("orders groups by slide index, null last, then key", () => {
    const lost = thread({ id: "l", slideKey: "z", slideIndex: null });
    const lost2 = thread({ id: "m", slideKey: "y", slideIndex: null });
    const groups = groupBySlide([lost, other, lost2, open, done]);
    expect(groups.map((g) => g.slideKey)).toEqual(["a", "b", "y", "z"]);
    expect(groups[0].threads).toEqual([open, done]);
    expect(groups[2].slideIndex).toBeNull();
  });
});

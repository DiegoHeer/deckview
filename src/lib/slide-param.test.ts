import { describe, expect, it } from "vitest";
import { slideParam, versionHref } from "./slide-param";

describe("slideParam", () => {
  it("reads a positive whole number", () => expect(slideParam("11")).toBe(11));
  it.each([undefined, "", "abc", "0", "-3", "2.5", "1e3", "07", ["4", "5"]])(
    "ignores %j",
    (raw) => expect(slideParam(raw)).toBeNull(),
  );
});

describe("versionHref", () => {
  it("keeps the slide on an older version", () =>
    expect(versionHref("/decks/d1", 1, 2, 11)).toBe("/decks/d1?v=1&slide=11"));
  it("keeps the slide on the current version", () =>
    expect(versionHref("/decks/d1", 2, 2, 11)).toBe("/decks/d1?slide=11"));
  it("adds nothing on slide 1 or unknown", () => {
    expect(versionHref("/decks/d1", 1, 2, 1)).toBe("/decks/d1?v=1");
    expect(versionHref("/decks/d1", 2, 2, null)).toBe("/decks/d1");
  });
});

import { describe, expect, it } from "vitest";
import { thumbnailUrl } from "./url";

describe("thumbnailUrl", () => {
  it("points at the version's thumbnail route", () => {
    expect(thumbnailUrl("abc", 3)).toBe("/api/decks/abc/versions/3/thumbnail");
  });

  it("adds the stamp as a cache buster", () => {
    expect(thumbnailUrl("abc", 3, 1700)).toBe(
      "/api/decks/abc/versions/3/thumbnail?v=1700",
    );
  });

  it("encodes the deck id", () => {
    expect(thumbnailUrl("a/b c", 1)).toBe(
      "/api/decks/a%2Fb%20c/versions/1/thumbnail",
    );
  });
});

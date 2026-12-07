import { describe, expect, it } from "vitest";
import { firstTab, tabAfterDecksChange } from "./workspace-tab";

describe("tabAfterDecksChange", () => {
  it("shows your own tab when you get a new deck of your own", () => {
    expect(tabAfterDecksChange("shared", 0, 1)).toBe("mine");
  });

  it("keeps the tab you picked when your decks did not grow", () => {
    expect(tabAfterDecksChange("shared", 2, 2)).toBe("shared");
    expect(tabAfterDecksChange("shared", 2, 1)).toBe("shared");
    expect(tabAfterDecksChange("mine", 2, 1)).toBe("mine");
  });
});

describe("firstTab", () => {
  it("opens My decks when there are no decks at all", () => {
    expect(firstTab(0, 0)).toBe("mine");
  });

  it("opens My decks when you have own decks", () => {
    expect(firstTab(2, 0)).toBe("mine");
    expect(firstTab(2, 3)).toBe("mine");
  });

  it("opens Shared with me when you only have shared decks", () => {
    expect(firstTab(0, 1)).toBe("shared");
  });
});

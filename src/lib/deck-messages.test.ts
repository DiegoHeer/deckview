import { describe, expect, it } from "vitest";
import { deckErrorMessage, deleteConfirmText } from "./deck-messages";

describe("deckErrorMessage", () => {
  it.each([
    ["not_found", "This deck is gone, or you cannot change it."],
    ["forbidden", "Only the owner can delete a deck."],
    ["invalid_title", "Enter a title of 1 to 120 characters."],
    ["not_orphaned", "This deck has an owner again."],
    ["no_such_user", "This person is no longer in DeckView."],
    ["owner_share", "You own this deck already."],
    ["not_owner", "Only the owner can share this deck."],
  ] as const)("explains %s", (code, message) => {
    expect(deckErrorMessage(code)).toBe(message);
  });
});

describe("deleteConfirmText", () => {
  it("names the deck and warns", () => {
    expect(deleteConfirmText("Pitch")).toBe(
      "Delete “Pitch”? This deletes all its versions and links. You cannot undo this.",
    );
  });
});

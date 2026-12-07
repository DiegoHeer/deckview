import type { DeckErrorCode } from "@/db/decks";

const MESSAGES: Record<DeckErrorCode, string> = {
  not_found: "This deck is gone, or you cannot change it.",
  forbidden: "Only the owner can delete a deck.",
  invalid_title: "Enter a title of 1 to 120 characters.",
  not_orphaned: "This deck has an owner again.",
  no_such_user: "This person is no longer in DeckView.",
  owner_share: "You own this deck already.",
  not_owner: "Only the owner can share this deck.",
};

export function deckErrorMessage(code: DeckErrorCode): string {
  return MESSAGES[code];
}

export function deleteConfirmText(title: string): string {
  return `Delete “${title}”? This deletes all its versions and links. You cannot undo this.`;
}

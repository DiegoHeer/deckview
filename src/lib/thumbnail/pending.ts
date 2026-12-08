import type { WorkspaceDeck } from "@/db/decks";

export function thumbnailKey(deck: WorkspaceDeck): string {
  return `${deck.id}:${deck.version}`;
}

export function pendingThumbnails(
  decks: WorkspaceDeck[],
  tried: ReadonlySet<string>,
): WorkspaceDeck[] {
  return decks.filter(
    (deck) =>
      (deck.access === "owner" || deck.access === "upload") &&
      deck.thumbStamp === null &&
      !tried.has(thumbnailKey(deck)),
  );
}

// A picture removed by "Redo thumbnail" must be made again, so its deck is no longer "tried".
export function forgetDecksWithPicture(
  decks: WorkspaceDeck[],
  tried: Set<string>,
): void {
  for (const deck of decks) {
    if (deck.thumbStamp !== null) tried.delete(thumbnailKey(deck));
  }
}

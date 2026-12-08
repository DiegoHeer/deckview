import type { WorkspaceDeck } from "@/db/decks";
import { FORMATS } from "@/lib/formats/registry";

export function thumbnailKey(deck: WorkspaceDeck): string {
  return `${deck.id}:${deck.version}`;
}

// PR B widens the shown kinds to "site" once HTML decks can capture themselves.
export function pendingThumbnails(
  decks: WorkspaceDeck[],
  tried: ReadonlySet<string>,
): WorkspaceDeck[] {
  return decks.filter(
    (deck) =>
      (deck.access === "owner" || deck.access === "upload") &&
      deck.thumbStamp === null &&
      FORMATS[deck.kind].show === "pdf" &&
      !tried.has(thumbnailKey(deck)),
  );
}

// A picture removed by "Redo picture" must be made again, so its deck is no longer "tried".
export function forgetDecksWithPicture(
  decks: WorkspaceDeck[],
  tried: Set<string>,
): void {
  for (const deck of decks) {
    if (deck.thumbStamp !== null) tried.delete(thumbnailKey(deck));
  }
}

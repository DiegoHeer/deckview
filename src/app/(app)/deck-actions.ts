"use server";

import { getDb } from "@/db/client";
import {
  DeckError,
  deckAccess,
  deleteDeck,
  getDeck,
  renameDeck,
} from "@/db/decks";
import { deckChange } from "@/lib/deck-change";
import type { ActionResult } from "@/lib/people-messages";
import { requireUser } from "@/lib/session";
import { removeDeckFiles } from "@/lib/upload/store";

export async function renameDeckAction(
  deckId: string,
  title: string,
): Promise<ActionResult> {
  const user = await requireUser();
  return deckChange(() => {
    const id = String(deckId);
    const access = deckAccess(getDb(), id, user.id);
    if (access !== "owner" && access !== "upload") {
      throw new DeckError("not_found");
    }
    renameDeck(getDb(), id, String(title));
    return "Renamed";
  });
}

export async function deleteDeckAction(deckId: string): Promise<ActionResult> {
  const user = await requireUser();
  return deckChange(() => {
    const id = String(deckId);
    const access = deckAccess(getDb(), id, user.id);
    if (!access) throw new DeckError("not_found");
    if (access !== "owner") throw new DeckError("forbidden");
    const title = getDeck(getDb(), id)?.title;
    deleteDeck(getDb(), id);
    removeDeckFiles(id);
    return `“${title}” deleted`;
  });
}

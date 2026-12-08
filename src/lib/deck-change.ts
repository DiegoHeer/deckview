import { revalidatePath } from "next/cache";
import { DeckError } from "@/db/decks";
import type { ActionResult } from "@/lib/action-result";
import { deckErrorMessage } from "./deck-messages";

// Runs a deck change for a Server Action: DeckError becomes a message.
export function deckChange(
  change: () => string,
  paths: string[] = ["/"],
): ActionResult {
  try {
    const message = change();
    for (const path of paths) revalidatePath(path);
    return { ok: true, message };
  } catch (e) {
    if (e instanceof DeckError) {
      return { ok: false, error: deckErrorMessage(e.code) };
    }
    throw e;
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { deckAccess, listVersions, restoreVersion } from "@/db/decks";
import { logger } from "@/lib/log";
import { requireUser } from "@/lib/session";
import { restoredText } from "@/lib/viewer-messages";

export type RestoreResult =
  | { ok: true; message: string; number: number }
  | { ok: false; error: string };

const GONE = "This deck or version is gone.";

const log = logger("deck");

export async function restoreVersionAction(
  deckId: string,
  number: number,
): Promise<RestoreResult> {
  const user = await requireUser();
  const id = String(deckId);
  const access = deckAccess(getDb(), id, user.id);
  if (!access) return { ok: false, error: GONE };
  if (access !== "owner") {
    return {
      ok: false,
      error: "Only the owner can make an old version current.",
    };
  }
  if (!listVersions(getDb(), id).some((v) => v.number === number)) {
    return { ok: false, error: GONE };
  }
  try {
    const restored = restoreVersion(getDb(), id, number, user.id);
    // Not the viewer page itself: the client moves to the current version,
    // and re-rendering ?v=N first would load the deck twice.
    revalidatePath("/");
    return {
      ok: true,
      message: restoredText(number, restored.number),
      number: restored.number,
    };
  } catch (err) {
    log.error({ err, deckId: id, number }, "Could not restore a version");
    return { ok: false, error: GONE };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { deckAccess, listVersions, restoreVersion } from "@/db/decks";
import { requireUser } from "@/lib/session";
import { restoredText } from "@/lib/viewer-messages";

export type RestoreResult =
  | { ok: true; message: string; number: number }
  | { ok: false; error: string };

export async function restoreVersionAction(
  deckId: string,
  number: number,
): Promise<RestoreResult> {
  const user = await requireUser();
  const id = String(deckId);
  const exists = listVersions(getDb(), id).some((v) => v.number === number);
  if (deckAccess(getDb(), id, user.id) !== "owner" || !exists) {
    return { ok: false, error: "This deck is gone." };
  }
  const restored = restoreVersion(getDb(), id, number, user.id);
  revalidatePath("/");
  revalidatePath(`/decks/${id}`);
  return {
    ok: true,
    message: restoredText(number, restored.number),
    number: restored.number,
  };
}

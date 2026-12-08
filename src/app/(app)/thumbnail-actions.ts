"use server";

import { deckStage } from "@/app/(viewer)/decks/[deckId]/load";
import { getDb } from "@/db/client";
import { currentVersion, deckAccess } from "@/db/decks";
import { readAuthEnv } from "@/lib/env";
import type { Show } from "@/lib/formats/registry";
import { requireUser } from "@/lib/session";

export type ThumbnailSource = { version: number; show: Show; src: string };

export async function thumbnailSourceAction(
  deckId: string,
): Promise<ThumbnailSource | null> {
  const user = await requireUser();
  const id = String(deckId);
  const access = deckAccess(getDb(), id, user.id);
  if (access !== "owner" && access !== "upload") return null;
  const version = currentVersion(getDb(), id);
  if (!version) return null;
  const { show, src } = deckStage(version, readAuthEnv().secret);
  return src ? { version: version.number, show, src } : null;
}

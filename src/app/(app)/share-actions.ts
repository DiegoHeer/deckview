"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { ShareAccess } from "@/db/shares";
import { readAuthEnv } from "@/lib/env";
import type { ActionResult } from "@/lib/people-messages";
import { requireUser } from "@/lib/session";
import {
  type ShareChange,
  type ShareView,
  shareChange,
  shareView,
} from "@/lib/share-change";

// Null unless the caller owns the deck.
export async function loadShare(deckId: string): Promise<ShareView | null> {
  const user = await requireUser();
  const signInUrl = `${readAuthEnv().appUrl}/sign-in`;
  return shareView(getDb(), user, String(deckId), signInUrl);
}

async function change(
  deckId: string,
  what: ShareChange,
): Promise<ActionResult> {
  const user = await requireUser();
  const id = String(deckId);
  const result = shareChange(getDb(), user, id, what);
  if (result.ok) {
    revalidatePath("/");
    revalidatePath(`/decks/${id}`);
  }
  return result;
}

export async function shareDeckAction(
  deckId: string,
  userId: string,
  access: ShareAccess,
): Promise<ActionResult> {
  return change(deckId, { kind: "set", userId: String(userId), access });
}

export async function unshareDeckAction(
  deckId: string,
  userId: string,
): Promise<ActionResult> {
  return change(deckId, { kind: "remove", userId: String(userId) });
}

export async function inviteAndShareAction(
  deckId: string,
  email: string,
  access: ShareAccess,
): Promise<ActionResult> {
  return change(deckId, { kind: "invite", email: String(email), access });
}

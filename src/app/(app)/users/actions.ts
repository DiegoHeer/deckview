"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { DeckError, deleteDeck, getDeck, reassignDeck } from "@/db/decks";
import {
  inviteUser,
  listUsers,
  type Role,
  removeUser,
  setRole,
  UserError,
} from "@/db/users";
import type { ActionResult } from "@/lib/action-result";
import { deckChange } from "@/lib/deck-change";
import { requireAdmin } from "@/lib/session";
import { removeDeckFiles } from "@/lib/upload/store";
import { userErrorMessage } from "@/lib/user-messages";

const ORPHAN_PATHS = ["/users", "/"];

async function asAdmin(
  change: (actorId: string) => string,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const message = change(admin.id);
    revalidatePath("/users");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof UserError) {
      return { ok: false, error: userErrorMessage(e.code) };
    }
    throw e;
  }
}

export async function inviteUserAction(email: string): Promise<ActionResult> {
  return asAdmin((actorId) => {
    const invited = inviteUser(getDb(), { email, invitedBy: actorId });
    return `Invite sent to ${invited.email}`;
  });
}

export async function changeRole(
  userId: string,
  role: Role,
): Promise<ActionResult> {
  return asAdmin((actorId) => {
    setRole(getDb(), actorId, userId, role);
    return role === "admin" ? "Now an admin" : "Now a member";
  });
}

export async function giveOrphan(
  deckId: string,
  userId: string,
): Promise<ActionResult> {
  await requireAdmin();
  return deckChange(() => {
    const heir = listUsers(getDb()).find((u) => u.id === String(userId));
    if (!heir) throw new DeckError("no_such_user");
    reassignDeck(getDb(), String(deckId), heir.id);
    return `Given to ${heir.name || heir.email}`;
  }, ORPHAN_PATHS);
}

export async function deleteOrphan(deckId: string): Promise<ActionResult> {
  await requireAdmin();
  return deckChange(() => {
    const deck = getDeck(getDb(), String(deckId));
    if (!deck) throw new DeckError("not_found");
    if (deck.ownerId) throw new DeckError("not_orphaned");
    deleteDeck(getDb(), deck.id);
    removeDeckFiles(deck.id);
    return `“${deck.title}” deleted`;
  }, ORPHAN_PATHS);
}

export async function removeUserAction(userId: string): Promise<ActionResult> {
  return asAdmin((actorId) => {
    removeUser(getDb(), actorId, userId);
    return "Removed";
  });
}

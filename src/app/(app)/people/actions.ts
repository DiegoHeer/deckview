"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { DeckError, deleteDeck, getDeck, reassignDeck } from "@/db/decks";
import {
  inviteUser,
  listPeople,
  PeopleError,
  type Role,
  removeUser,
  setRole,
} from "@/db/people";
import { deckChange } from "@/lib/deck-change";
import { type ActionResult, peopleErrorMessage } from "@/lib/people-messages";
import { requireAdmin } from "@/lib/session";
import { removeDeckFiles } from "@/lib/upload/store";

const ORPHAN_PATHS = ["/people", "/"];

async function asAdmin(
  change: (actorId: string) => string,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const message = change(admin.id);
    revalidatePath("/people");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof PeopleError) {
      return { ok: false, error: peopleErrorMessage(e.code) };
    }
    throw e;
  }
}

export async function invitePerson(email: string): Promise<ActionResult> {
  return asAdmin((actorId) => {
    const person = inviteUser(getDb(), { email, invitedBy: actorId });
    return `Invite sent to ${person.email}`;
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
    const heir = listPeople(getDb()).find((p) => p.id === String(userId));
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

export async function removePerson(userId: string): Promise<ActionResult> {
  return asAdmin((actorId) => {
    removeUser(getDb(), actorId, userId);
    return "Removed";
  });
}

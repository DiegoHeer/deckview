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
import type { SessionUser } from "@/lib/auth";
import { deckChange } from "@/lib/deck-change";
import { logger } from "@/lib/log";
import { emailInvite } from "@/lib/mail";
import { requireAdmin } from "@/lib/session";
import { removeDeckFiles } from "@/lib/upload/store";
import { inviteMessage, userErrorMessage } from "@/lib/user-messages";

const USERS_PATH = "/settings/users";
const ORPHAN_PATHS = [USERS_PATH, "/"];
const audit = logger("audit");

async function asAdmin(
  change: (admin: SessionUser) => string,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const message = change(admin);
    revalidatePath(USERS_PATH);
    return { ok: true, message };
  } catch (e) {
    if (e instanceof UserError) {
      return { ok: false, error: userErrorMessage(e.code) };
    }
    throw e;
  }
}

export async function inviteUserAction(email: string): Promise<ActionResult> {
  return asAdmin((admin) => {
    const invited = inviteUser(getDb(), { email, invitedBy: admin.id });
    const emailed = emailInvite(getDb(), {
      to: invited.email,
      inviterName: admin.name || admin.email,
    });
    audit.info(
      { adminId: admin.id, userId: invited.id, emailed },
      "User invited",
    );
    return inviteMessage(invited.email, emailed);
  });
}

export async function changeRole(
  userId: string,
  role: Role,
): Promise<ActionResult> {
  return asAdmin((admin) => {
    setRole(getDb(), admin.id, userId, role);
    audit.info({ adminId: admin.id, userId, role }, "Role changed");
    return role === "admin" ? "Now an admin" : "Now a member";
  });
}

export async function giveOrphan(
  deckId: string,
  userId: string,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  return deckChange(() => {
    const heir = listUsers(getDb()).find((u) => u.id === String(userId));
    if (!heir) throw new DeckError("no_such_user");
    reassignDeck(getDb(), String(deckId), heir.id);
    audit.info(
      { adminId: admin.id, deckId: String(deckId), userId: heir.id },
      "Deck given away",
    );
    return `Given to ${heir.name || heir.email}`;
  }, ORPHAN_PATHS);
}

export async function deleteOrphan(deckId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  return deckChange(() => {
    const deck = getDeck(getDb(), String(deckId));
    if (!deck) throw new DeckError("not_found");
    if (deck.ownerId) throw new DeckError("not_orphaned");
    deleteDeck(getDb(), deck.id);
    removeDeckFiles(deck.id);
    audit.info({ adminId: admin.id, deckId: deck.id }, "Orphan deck deleted");
    return `“${deck.title}” deleted`;
  }, ORPHAN_PATHS);
}

export async function removeUserAction(userId: string): Promise<ActionResult> {
  return asAdmin((admin) => {
    removeUser(getDb(), admin.id, userId);
    audit.info({ adminId: admin.id, userId }, "User removed");
    return "Removed";
  });
}

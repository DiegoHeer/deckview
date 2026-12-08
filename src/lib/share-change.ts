import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { DeckError, deckAccess } from "@/db/decks";
import { user } from "@/db/schema";
import {
  type Candidate,
  listShareCandidates,
  listShares,
  removeShare,
  SHARE_ACCESS,
  type ShareAccess,
  type SharePerson,
  setShare,
} from "@/db/shares";
import { inviteAndShare, type Role, UserError } from "@/db/users";
import type { ActionResult } from "@/lib/action-result";
import { emailShare } from "@/lib/mail";
import { deckErrorMessage } from "./deck-messages";
import { userErrorMessage } from "./user-messages";

export type ShareActor = { id: string; role?: Role | null };

export type ShareChange =
  | { kind: "set"; userId: string; access: ShareAccess }
  | { kind: "remove"; userId: string }
  | { kind: "invite"; email: string; access: ShareAccess };

export type ShareView = {
  owner: { name: string; email: string };
  shares: SharePerson[];
  candidates: Candidate[];
  canInvite: boolean;
  // Only admins invite, so only they get the link to send.
  signInUrl: string | null;
};

const ADMIN_ONLY = "Only an admin can invite people.";
const BAD_ACCESS = "Choose Can view or Can upload versions.";

export function shareChange(
  db: Db,
  actor: ShareActor,
  deckId: string,
  change: ShareChange,
): ActionResult {
  try {
    requireOwner(db, actor, deckId);
    if ("access" in change && !SHARE_ACCESS.includes(change.access)) {
      return { ok: false, error: BAD_ACCESS };
    }
    if (change.kind === "invite" && actor.role !== "admin") {
      return { ok: false, error: ADMIN_ONLY };
    }
    return { ok: true, message: apply(db, actor, deckId, change) };
  } catch (e) {
    if (e instanceof DeckError) {
      return { ok: false, error: deckErrorMessage(e.code) };
    }
    if (e instanceof UserError) {
      return { ok: false, error: userErrorMessage(e.code) };
    }
    throw e;
  }
}

export function shareView(
  db: Db,
  actor: ShareActor,
  deckId: string,
  signInUrl: string,
): ShareView | null {
  if (deckAccess(db, deckId, actor.id) !== "owner") return null;
  const owner = db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, actor.id))
    .get();
  if (!owner) return null;
  return {
    owner,
    shares: listShares(db, deckId),
    candidates: listShareCandidates(db, deckId),
    canInvite: actor.role === "admin",
    signInUrl: actor.role === "admin" ? signInUrl : null,
  };
}

export function requireOwner(db: Db, actor: ShareActor, deckId: string) {
  const access = deckAccess(db, deckId, actor.id);
  if (!access) throw new DeckError("not_found");
  if (access !== "owner") throw new DeckError("not_owner");
}

function apply(
  db: Db,
  actor: ShareActor,
  deckId: string,
  change: ShareChange,
): string {
  switch (change.kind) {
    case "remove":
      removeShare(db, deckId, change.userId);
      return "Access removed";
    case "set": {
      const isNew = !listShares(db, deckId).some(
        (s) => s.userId === change.userId,
      );
      const person = setShare(db, deckId, change.userId, change.access);
      if (!isNew) return "Access changed";
      const emailed = emailShare(db, {
        to: person.email,
        sharerId: actor.id,
        deckId,
        invited: false,
      });
      return sharedMessage(person, emailed);
    }
    case "invite": {
      const { person, invited, isNewShare } = inviteAndShare(db, {
        email: change.email,
        invitedBy: actor.id,
        deckId,
        access: change.access,
      });
      const emailed =
        isNewShare &&
        emailShare(db, {
          to: person.email,
          sharerId: actor.id,
          deckId,
          invited,
        });
      return sharedMessage(person, emailed);
    }
  }
}

function sharedMessage(
  person: { name: string; email: string },
  emailed: boolean,
): string {
  const shared = `Shared with ${displayName(person)}`;
  return emailed ? `${shared} and emailed` : shared;
}

function displayName(person: { name: string; email: string }): string {
  return person.name || person.email;
}

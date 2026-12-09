import type { DeckAccess } from "@/db/decks";

export type GuestActor = {
  kind: "guest";
  email: string;
  verified: boolean;
  visitorId: string;
  linkId: string;
};
export type UserActor = {
  kind: "user";
  userId: string;
  access: DeckAccess | null;
};
export type CommentActor = UserActor | GuestActor;

export type NoteAuthor = {
  authorUserId: string | null;
  authorEmail: string | null;
  authorVisitorId: string | null;
  authorVerified: boolean;
};

type NoteState = NoteAuthor & { deletedAt: Date | null };

function hasAccess(actor: CommentActor): actor is UserActor {
  return actor.kind === "user" && actor.access !== null;
}

function isOwner(actor: CommentActor): boolean {
  return actor.kind === "user" && actor.access === "owner";
}

export function isSameGuest(actor: GuestActor, note: NoteAuthor): boolean {
  if (note.authorUserId !== null || note.authorEmail === null) return false;
  if (note.authorEmail.toLowerCase() !== actor.email.toLowerCase())
    return false;
  const bothVerified = actor.verified && note.authorVerified;
  return bothVerified || note.authorVisitorId === actor.visitorId;
}

export function isAuthor(actor: CommentActor, note: NoteAuthor): boolean {
  if (actor.kind === "guest") return isSameGuest(actor, note);
  return note.authorUserId === actor.userId;
}

export function canSeeThread(
  actor: CommentActor,
  starter: NoteAuthor,
): boolean {
  if (actor.kind === "guest") return isSameGuest(actor, starter);
  return hasAccess(actor);
}

export function canEditNote(actor: CommentActor, note: NoteState): boolean {
  if (note.deletedAt !== null) return false;
  if (actor.kind === "user" && !hasAccess(actor)) return false;
  return isAuthor(actor, note);
}

export function canDeleteNote(actor: CommentActor, note: NoteState): boolean {
  if (note.deletedAt !== null) return false;
  if (actor.kind === "user" && !hasAccess(actor)) return false;
  return isOwner(actor) || isAuthor(actor, note);
}

export function canResolveThread(
  actor: CommentActor,
  starter: NoteAuthor,
): boolean {
  if (actor.kind === "guest") return isSameGuest(actor, starter);
  return hasAccess(actor);
}

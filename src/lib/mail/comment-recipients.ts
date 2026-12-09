import { and, asc, eq, isNull, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { deckAccess, getDeck } from "@/db/decks";
import { isLinkActive } from "@/db/links";
import { type Comment, comment, publicLink, user } from "@/db/schema";

export type CommentRecipient = { to: string; url: string };

type Writer = { email: string; name: string };

function memberWriter(db: Db, userId: string | null): Writer | null {
  if (!userId) return null;
  const member = db.select().from(user).where(eq(user.id, userId)).get();
  if (!member) return null;
  return {
    email: member.email.toLowerCase(),
    name: member.name || member.email,
  };
}

function noteWriter(db: Db, note: Comment): Writer | null {
  if (note.authorUserId) return memberWriter(db, note.authorUserId);
  if (!note.authorEmail) return null;
  const email = note.authorEmail.toLowerCase();
  // Anyone can type an email, so an unverified one must not read as a name.
  return {
    email,
    name: note.authorVerified ? email : `${email} (not verified)`,
  };
}

function threadIdOf(note: Comment): string {
  return note.parentId ?? note.id;
}

function liveThreadNotes(db: Db, threadId: string): Comment[] {
  return db
    .select()
    .from(comment)
    .where(
      and(
        or(eq(comment.id, threadId), eq(comment.parentId, threadId)),
        isNull(comment.deletedAt),
      ),
    )
    .orderBy(asc(comment.createdAt))
    .all();
}

function liveGuestUrl(db: Db, note: Comment, appUrl: string, now: number) {
  if (!note.linkId) return null;
  const link = db
    .select()
    .from(publicLink)
    .where(eq(publicLink.id, note.linkId))
    .get();
  if (!link || !isLinkActive(link, now)) return null;
  // The guest page shows a thread only on a link that verifies emails for comments.
  if (!link.allowComments || !link.requireEmail || !link.verifyEmail)
    return null;
  return `${appUrl}/s/${link.name}?comment=${threadIdOf(note)}`;
}

// Null when the note is missing or deleted, or its writer is a former member.
export function commentRecipients(
  db: Db,
  noteId: string,
  appUrl: string,
  now = Date.now(),
): {
  deckId: string;
  deckTitle: string;
  who: string;
  body: string;
  recipients: CommentRecipient[];
} | null {
  const note = db.select().from(comment).where(eq(comment.id, noteId)).get();
  if (!note || note.deletedAt) return null;
  const deck = getDeck(db, note.deckId);
  const writer = noteWriter(db, note);
  if (!deck || !writer) return null;

  const teamUrl = `${appUrl}/decks/${deck.id}?comment=${threadIdOf(note)}`;
  const found = new Map<string, CommentRecipient>();
  const add = (email: string | null | undefined, url: string | null) => {
    const to = email?.toLowerCase();
    if (!to || !url || to === writer.email || found.has(to)) return;
    found.set(to, { to, url });
  };

  if (note.parentId) {
    for (const n of liveThreadNotes(db, threadIdOf(note))) {
      if (n.authorUserId) {
        if (!deckAccess(db, deck.id, n.authorUserId)) continue;
        add(memberWriter(db, n.authorUserId)?.email, teamUrl);
      } else if (n.authorVerified) {
        add(n.authorEmail, liveGuestUrl(db, n, appUrl, now));
      }
    }
  }
  add(memberWriter(db, deck.ownerId)?.email, teamUrl);

  return {
    deckId: deck.id,
    deckTitle: deck.title,
    who: writer.name,
    body: note.body,
    recipients: [...found.values()],
  };
}

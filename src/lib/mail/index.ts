import { eq } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import { hasRecentOutbox } from "@/db/outbox";
import { deck, publicLink, user } from "@/db/schema";
import { readAuthEnv } from "@/lib/env";
import { logger } from "@/lib/log";
import { commentRecipients } from "./comment-recipients";
import { mailEnabled } from "./config";
import { enqueueEmail } from "./queue";
import { commentEmail } from "./templates/comment";
import { inviteEmail } from "./templates/invite";
import { linkCodeEmail } from "./templates/link-code";
import { ALERT_GAP_MS, linkOpenedEmail } from "./templates/link-opened";
import { shareEmail } from "./templates/share";

const log = logger("mail");

type LinkOpened = { linkId: string; viewerEmail: string | null };

// For link analytics: call it when a device opens a public link for the first
// time. Never throws; does nothing while SMTP is off.
export function notifyLinkOpened(input: LinkOpened): void {
  try {
    queueLinkOpened(getDb(), input);
  } catch (e) {
    log.error(
      { err: e, linkId: input.linkId },
      "Could not queue the link-opened email",
    );
  }
}

export function queueLinkOpened(
  db: Db,
  input: LinkOpened,
  now = new Date(),
): boolean {
  return neverThrow("link-opened", () => {
    const found = openedLink(db, input.linkId);
    if (!found) return false;
    const since = new Date(now.getTime() - ALERT_GAP_MS);
    if (hasRecentOutbox(db, "link_opened", input.linkId, since)) return false;
    const email = linkOpenedEmail({
      deckTitle: found.deckTitle,
      linkName: found.label || found.name,
      viewerEmail: input.viewerEmail,
      analyticsUrl: `${appUrl()}/decks/${found.deckId}/analytics`,
      appUrl: appUrl(),
    });
    return enqueueEmail(
      db,
      {
        kind: "link_opened",
        to: found.ownerEmail,
        refKey: input.linkId,
        ...email,
      },
      now,
    );
  });
}

// Call it after a comment or reply was saved. Never throws; does nothing
// while SMTP is off.
export function notifyComment(noteId: string): void {
  try {
    if (!mailEnabled()) return;
    queueComment(getDb(), noteId);
  } catch (e) {
    log.error({ err: e, noteId }, "Could not queue the comment email");
  }
}

// Returns how many emails were queued. One failed recipient does not stop
// the others.
export function queueComment(db: Db, noteId: string, now = new Date()): number {
  let queued = 0;
  neverThrow("comment", () => {
    const found = commentRecipients(db, noteId, appUrl(), now.getTime());
    if (!found) return false;
    for (const to of found.recipients) {
      const written = neverThrow("comment", () =>
        queueCommentTo(db, found, to, now),
      );
      if (written) queued++;
    }
    return true;
  });
  return queued;
}

type FoundComment = NonNullable<ReturnType<typeof commentRecipients>>;

function queueCommentTo(
  db: Db,
  found: FoundComment,
  { to, url }: FoundComment["recipients"][number],
  now: Date,
): boolean {
  const refKey = `${found.deckId}:${to}`;
  const since = new Date(now.getTime() - ALERT_GAP_MS);
  if (hasRecentOutbox(db, "comment", refKey, since)) return false;
  const email = commentEmail({
    deckTitle: found.deckTitle,
    who: found.who,
    excerpt: found.body,
    url,
  });
  return enqueueEmail(db, { kind: "comment", to, refKey, ...email }, now);
}

export function emailInvite(
  db: Db,
  input: { to: string; inviterName: string },
): boolean {
  return neverThrow("invite", () => {
    const email = inviteEmail({
      inviterName: input.inviterName,
      signInUrl: `${appUrl()}/sign-in`,
      appUrl: appUrl(),
    });
    return enqueueEmail(db, { kind: "invite", to: input.to, ...email });
  });
}

export function emailShare(
  db: Db,
  input: { userId: string; sharerId: string; deckId: string },
): boolean {
  return neverThrow("share", () => {
    const found = sharedDeck(db, input.deckId, input.sharerId);
    const to = recipient(db, input.userId);
    if (!found || !to) return false;
    // Someone who has not signed in yet cannot open a deck link.
    const invited = to.status === "invited";
    const email = shareEmail({
      sharerName: found.sharerName || found.sharerEmail,
      deckTitle: found.deckTitle,
      url: invited
        ? `${appUrl()}/sign-in`
        : `${appUrl()}/decks/${input.deckId}`,
      invited,
      appUrl: appUrl(),
    });
    // For someone not signed in yet this email is their invite.
    return enqueueEmail(db, {
      kind: "share",
      gate: invited ? "invite" : "share",
      to: to.email,
      ...email,
    });
  });
}

export function emailLinkCode(
  db: Db,
  input: { to: string; linkId: string; deckTitle: string; code: string },
): boolean {
  return neverThrow("link code", () => {
    const email = linkCodeEmail({
      deckTitle: input.deckTitle,
      code: input.code,
      appUrl: appUrl(),
    });
    return enqueueEmail(db, {
      kind: "link_code",
      to: input.to,
      refKey: input.linkId,
      ...email,
    });
  });
}

function recipient(db: Db, userId: string) {
  return db
    .select({ email: user.email, status: user.status })
    .from(user)
    .where(eq(user.id, userId))
    .get();
}

// An email must never fail the action that caused it.
function neverThrow(label: string, queue: () => boolean): boolean {
  if (!mailEnabled()) return false;
  try {
    return queue();
  } catch (e) {
    log.error({ err: e, kind: label }, "Could not queue an email");
    return false;
  }
}

function appUrl(): string {
  return readAuthEnv().appUrl;
}

function sharedDeck(db: Db, deckId: string, sharerId: string) {
  return db
    .select({
      deckTitle: deck.title,
      sharerName: user.name,
      sharerEmail: user.email,
    })
    .from(deck)
    .innerJoin(user, eq(user.id, sharerId))
    .where(eq(deck.id, deckId))
    .get();
}

function openedLink(db: Db, linkId: string) {
  return db
    .select({
      name: publicLink.name,
      label: publicLink.label,
      deckId: deck.id,
      deckTitle: deck.title,
      ownerEmail: user.email,
    })
    .from(publicLink)
    .innerJoin(deck, eq(deck.id, publicLink.deckId))
    .innerJoin(user, eq(user.id, deck.ownerId))
    .where(eq(publicLink.id, linkId))
    .get();
}

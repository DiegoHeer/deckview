import {
  and,
  asc,
  eq,
  getTableColumns,
  isNull,
  ne,
  type SQL,
  sql,
} from "drizzle-orm";
import {
  type CommentActor,
  canDeleteNote,
  canEditNote,
  canResolveThread,
  canSeeThread,
  type NoteAuthor,
} from "@/lib/comments/rules";
import type { Db } from "./client";
import { type Comment, comment, deckVersion, user } from "./schema";

export type Spot = {
  slideKey: string;
  slideIndex: number | null;
  x: number;
  y: number;
};

export type CommentErrorCode = "not_found" | "forbidden";

export class CommentError extends Error {
  readonly code: CommentErrorCode;
  constructor(code: CommentErrorCode) {
    super(code);
    this.name = "CommentError";
    this.code = code;
  }
}

export type NoteView = {
  id: string;
  authorName: string;
  guest: boolean;
  verified: boolean;
  body: string | null;
  createdAt: number;
  edited: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

export type ThreadView = NoteView & {
  number: number;
  versionNumber: number;
  slideKey: string;
  slideIndex: number | null;
  x: number;
  y: number;
  resolved: boolean;
  canResolve: boolean;
  replies: NoteView[];
};

type Extra = { visitId?: string | null };
type Row = Comment & { userName: string | null; versionNumber: number };
type Thread = { starter: Row; replies: Row[] };

const FORMER_MEMBER = "Former member";

function authorFields(actor: CommentActor) {
  if (actor.kind === "user") return { authorUserId: actor.userId };
  return {
    authorEmail: actor.email.toLowerCase(),
    authorVisitorId: actor.visitorId,
    authorVerified: actor.verified,
    linkId: actor.linkId,
  };
}

function resolverId(actor: CommentActor): string {
  return actor.kind === "user" ? actor.userId : actor.email.toLowerCase();
}

function getDeckNote(db: Db, deckId: string, noteId: string): Comment {
  const note = db
    .select()
    .from(comment)
    .where(and(eq(comment.id, noteId), eq(comment.deckId, deckId)))
    .get();
  if (!note) throw new CommentError("not_found");
  return note;
}

function starterOf(db: Db, deckId: string, note: Comment): Comment {
  return note.parentId ? getDeckNote(db, deckId, note.parentId) : note;
}

function hasLiveReply(db: Db, starter: Comment): boolean {
  return !!db
    .select({ id: comment.id })
    .from(comment)
    .where(and(eq(comment.parentId, starter.id), isNull(comment.deletedAt)))
    .get();
}

function requireVisible(db: Db, actor: CommentActor, starter: Comment): void {
  const shown = starter.deletedAt === null || hasLiveReply(db, starter);
  if (!shown || !canSeeThread(actor, starter))
    throw new CommentError("not_found");
}

function requireThread(
  db: Db,
  actor: CommentActor,
  deckId: string,
  threadId: string,
): Comment {
  const thread = getDeckNote(db, deckId, threadId);
  if (thread.parentId !== null) throw new CommentError("not_found");
  requireVisible(db, actor, thread);
  return thread;
}

const NO_AUTHOR: NoteAuthor = {
  authorUserId: null,
  authorEmail: null,
  authorVisitorId: null,
  authorVerified: false,
};

function requireVersionOfDeck(db: Db, deckId: string, versionId: string) {
  const found = db
    .select({ id: deckVersion.id })
    .from(deckVersion)
    .where(and(eq(deckVersion.id, versionId), eq(deckVersion.deckId, deckId)))
    .get();
  if (!found) throw new CommentError("not_found");
}

function requireAllowed(allowed: boolean): void {
  if (!allowed) throw new CommentError("forbidden");
}

export function insertThread(
  db: Db,
  actor: CommentActor,
  deckId: string,
  versionId: string,
  spot: Spot,
  body: string,
  extra: Extra = {},
  now = new Date(),
): Comment {
  requireVersionOfDeck(db, deckId, versionId);
  const author = authorFields(actor);
  if (!canSeeThread(actor, { ...NO_AUTHOR, ...author }))
    throw new CommentError("not_found");
  return db
    .insert(comment)
    .values({
      deckId,
      versionId,
      ...spot,
      body,
      visitId: extra.visitId ?? null,
      createdAt: now,
      ...author,
    })
    .returning()
    .get();
}

export function insertReply(
  db: Db,
  actor: CommentActor,
  deckId: string,
  threadId: string,
  body: string,
  extra: Extra = {},
  now = new Date(),
): Comment {
  const thread = requireThread(db, actor, deckId, threadId);
  return db
    .insert(comment)
    .values({
      deckId,
      versionId: thread.versionId,
      slideKey: thread.slideKey,
      slideIndex: thread.slideIndex,
      parentId: thread.id,
      body,
      visitId: extra.visitId ?? null,
      createdAt: now,
      ...authorFields(actor),
    })
    .returning()
    .get();
}

export function editNote(
  db: Db,
  actor: CommentActor,
  deckId: string,
  noteId: string,
  body: string,
  now = new Date(),
): void {
  const note = getDeckNote(db, deckId, noteId);
  requireVisible(db, actor, starterOf(db, deckId, note));
  requireAllowed(canEditNote(actor, note));
  db.update(comment)
    .set({ body, editedAt: now })
    .where(eq(comment.id, noteId))
    .run();
}

export function deleteNote(
  db: Db,
  actor: CommentActor,
  deckId: string,
  noteId: string,
  now = new Date(),
): void {
  const note = getDeckNote(db, deckId, noteId);
  requireVisible(db, actor, starterOf(db, deckId, note));
  requireAllowed(canDeleteNote(actor, note));
  db.update(comment)
    .set({ deletedAt: now })
    .where(eq(comment.id, noteId))
    .run();
}

export function setResolved(
  db: Db,
  actor: CommentActor,
  deckId: string,
  threadId: string,
  resolved: boolean,
  now = new Date(),
): void {
  const thread = requireThread(db, actor, deckId, threadId);
  requireAllowed(canResolveThread(actor, thread));
  db.update(comment)
    .set(
      resolved
        ? { resolvedAt: now, resolvedBy: resolverId(actor) }
        : { resolvedAt: null, resolvedBy: null },
    )
    .where(eq(comment.id, threadId))
    .run();
}

function loadRows(db: Db, deckId: string, scope?: SQL) {
  return db
    .select({
      ...getTableColumns(comment),
      userName: sql<
        string | null
      >`coalesce(nullif(${user.name}, ''), ${user.email})`,
      versionNumber: deckVersion.number,
    })
    .from(comment)
    .innerJoin(deckVersion, eq(deckVersion.id, comment.versionId))
    .leftJoin(user, eq(user.id, comment.authorUserId))
    .where(and(eq(comment.deckId, deckId), scope))
    .orderBy(asc(comment.createdAt), asc(sql`${comment}.rowid`))
    .all();
}

// A deleted first note stays only while live replies hang under it.
function visibleThreads(rows: Row[], actor: CommentActor): Thread[] {
  const live = rows.filter((r) => r.deletedAt === null);
  return rows
    .filter((r) => r.parentId === null && canSeeThread(actor, r))
    .map((starter) => ({
      starter,
      replies: live.filter((r) => r.parentId === starter.id),
    }))
    .filter((t) => t.starter.deletedAt === null || t.replies.length > 0);
}

function noteView(actor: CommentActor, row: Row): NoteView {
  return {
    id: row.id,
    authorName: row.userName ?? row.authorEmail ?? FORMER_MEMBER,
    guest: row.authorUserId === null && row.authorEmail !== null,
    verified: row.authorVerified,
    body: row.deletedAt === null ? row.body : null,
    createdAt: row.createdAt.getTime(),
    edited: row.editedAt !== null,
    canEdit: canEditNote(actor, row),
    canDelete: canDeleteNote(actor, row),
  };
}

function threadView(
  actor: CommentActor,
  { starter, replies }: Thread,
  index: number,
): ThreadView {
  return {
    ...noteView(actor, starter),
    number: index + 1,
    versionNumber: starter.versionNumber,
    slideKey: starter.slideKey,
    slideIndex: starter.slideIndex,
    x: starter.x ?? 0,
    y: starter.y ?? 0,
    resolved: starter.resolvedAt !== null,
    canResolve: canResolveThread(actor, starter),
    replies: replies.map((r) => noteView(actor, r)),
  };
}

export function listThreads(
  db: Db,
  actor: CommentActor,
  deckId: string,
  versionId: string,
): ThreadView[] {
  const rows = loadRows(db, deckId, eq(comment.versionId, versionId));
  return visibleThreads(rows, actor).map((t, i) => threadView(actor, t, i));
}

export function openThreadsElsewhere(
  db: Db,
  actor: CommentActor,
  deckId: string,
  versionId: string,
): { count: number; newest: number | null } {
  const rows = loadRows(db, deckId, ne(comment.versionId, versionId));
  const open = visibleThreads(rows, actor).filter(
    (t) => t.starter.resolvedAt === null,
  );
  const numbers = open.map((t) => t.starter.versionNumber);
  return {
    count: open.length,
    newest: numbers.length > 0 ? Math.max(...numbers) : null,
  };
}

export function findThread(
  db: Db,
  actor: CommentActor,
  deckId: string,
  threadId: string,
): { versionNumber: number } | null {
  const thread = visibleThreads(loadRows(db, deckId), actor).find(
    (t) => t.starter.id === threadId,
  );
  return thread ? { versionNumber: thread.starter.versionNumber } : null;
}

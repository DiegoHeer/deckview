import type { Db } from "@/db/client";
import {
  CommentError,
  type CommentErrorCode,
  countGuestNotesSince,
  deleteNote,
  editNote,
  insertReply,
  insertThread,
  listThreads,
  listThreadsElsewhere,
  openThreadsElsewhere,
  type Spot,
  setResolved,
  type ThreadView,
} from "@/db/comments";
import { listVersions } from "@/db/decks";
import { logger } from "@/lib/log";
import { notifyComment } from "@/lib/mail";
import { cleanBody, cleanSpot } from "./body";
import type { CommentActor } from "./rules";

const log = logger("comments");

export type CommentChange =
  | { kind: "thread"; version: number; spot: unknown; body: unknown }
  | { kind: "reply"; threadId: string; body: unknown }
  | { kind: "edit"; noteId: string; body: unknown }
  | { kind: "delete"; noteId: string }
  | { kind: "resolve"; threadId: string; resolved: boolean };

export type CommentsView = {
  version: number;
  threads: ThreadView[];
  elsewhere: { count: number; newest: number | null };
  // Threads on versions the viewer cannot open: shown as text only.
  older: ThreadView[];
};

export type CommentsResult =
  | { ok: true; view: CommentsView; noteId?: string }
  | { ok: false; error: string };

type ViewOptions = { olderAsText?: boolean };
type Extra = { visitId?: string | null } & ViewOptions;

export const GUEST_NOTE_LIMIT = 30;
export const GUEST_NOTE_WINDOW_MS = 3_600_000;

export const COMMENT_ERRORS: Record<
  CommentErrorCode | "invalid" | "invalid_spot" | "limited" | "failed",
  string
> = {
  invalid: "Write 1 to 2000 characters.",
  invalid_spot: "Pick a spot on the slide.",
  limited: "You have posted a lot of comments. Try again later.",
  failed: "Could not save the comment. Try again.",
  not_found: "This comment is gone.",
  forbidden: "You can't change this comment.",
};

const MAX_SLIDE_KEY = 200;
const NO_THREADS_ELSEWHERE = { count: 0, newest: null };

class InvalidInput extends Error {}
class InvalidSpot extends Error {}
class Limited extends Error {}

function versionIdOf(db: Db, deckId: string, number: number): string | null {
  return listVersions(db, deckId).find((v) => v.number === number)?.id ?? null;
}

// olderAsText: the viewer cannot switch versions, so it gets the other
// versions' threads as text instead of a count that links to them.
export function commentsView(
  db: Db,
  actor: CommentActor,
  deckId: string,
  version: number,
  opts: ViewOptions = {},
): CommentsView | null {
  const versionId = versionIdOf(db, deckId, version);
  if (!versionId) return null;
  const threads = listThreads(db, actor, deckId, versionId);
  if (opts.olderAsText) {
    const older = listThreadsElsewhere(db, actor, deckId, versionId);
    return { version, threads, elsewhere: NO_THREADS_ELSEWHERE, older };
  }
  const elsewhere = openThreadsElsewhere(db, actor, deckId, versionId);
  return { version, threads, elsewhere, older: [] };
}

function requireUnderLimit(db: Db, actor: CommentActor, now = new Date()) {
  if (actor.kind !== "guest") return;
  const since = new Date(now.getTime() - GUEST_NOTE_WINDOW_MS);
  const posted = countGuestNotesSince(db, actor, since);
  if (posted >= GUEST_NOTE_LIMIT) throw new Limited();
}

function requireBody(input: unknown): string {
  const body = cleanBody(input);
  if (body === null) throw new InvalidInput();
  return body;
}

function requireSpot(input: unknown): Spot {
  const raw = (input ?? {}) as Record<string, unknown>;
  const point = cleanSpot(raw.x, raw.y, raw.w, raw.h);
  const { slideKey, slideIndex } = raw;
  const keyOk =
    typeof slideKey === "string" && slideKey.length <= MAX_SLIDE_KEY;
  const indexOk =
    slideIndex === null ||
    (typeof slideIndex === "number" &&
      Number.isInteger(slideIndex) &&
      slideIndex >= 0);
  if (!point || !keyOk || !indexOk) throw new InvalidSpot();
  return { slideKey, slideIndex, ...point };
}

function requireVersionId(db: Db, deckId: string, number: number): string {
  const id = versionIdOf(db, deckId, number);
  if (!id) throw new CommentError("not_found");
  return id;
}

function apply(
  db: Db,
  actor: CommentActor,
  deckId: string,
  change: CommentChange,
  extra: Extra,
  now?: Date,
): string | undefined {
  switch (change.kind) {
    case "thread": {
      const versionId = requireVersionId(db, deckId, change.version);
      const spot = requireSpot(change.spot);
      const body = requireBody(change.body);
      requireUnderLimit(db, actor, now);
      return insertThread(db, actor, deckId, versionId, spot, body, extra, now)
        .id;
    }
    case "reply": {
      const body = requireBody(change.body);
      requireUnderLimit(db, actor, now);
      return insertReply(db, actor, deckId, change.threadId, body, extra, now)
        .id;
    }
    case "edit":
      editNote(db, actor, deckId, change.noteId, requireBody(change.body), now);
      return undefined;
    case "delete":
      deleteNote(db, actor, deckId, change.noteId, now);
      return undefined;
    case "resolve":
      setResolved(db, actor, deckId, change.threadId, change.resolved, now);
      return undefined;
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof InvalidInput) return COMMENT_ERRORS.invalid;
  if (error instanceof InvalidSpot) return COMMENT_ERRORS.invalid_spot;
  if (error instanceof Limited) return COMMENT_ERRORS.limited;
  if (error instanceof CommentError) return COMMENT_ERRORS[error.code];
  log.error({ err: error }, "Could not change a comment");
  return COMMENT_ERRORS.failed;
}

export function applyCommentChange(
  db: Db,
  actor: CommentActor,
  deckId: string,
  version: number,
  change: CommentChange,
  extra: Extra = {},
  now?: Date,
): CommentsResult {
  try {
    if (actor.kind === "user" && actor.access === null)
      throw new CommentError("not_found");
    requireVersionId(db, deckId, version);
    if (change.kind === "thread" && change.version !== version)
      throw new CommentError("not_found");
    const noteId = apply(db, actor, deckId, change, extra, now);
    if (noteId) notifyComment(noteId);
    const view = commentsView(db, actor, deckId, version, extra);
    if (!view) throw new CommentError("not_found");
    return noteId ? { ok: true, view, noteId } : { ok: true, view };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

import type { Db } from "@/db/client";
import {
  CommentError,
  type CommentErrorCode,
  deleteNote,
  editNote,
  insertReply,
  insertThread,
  listThreads,
  openThreadsElsewhere,
  type Spot,
  setResolved,
  type ThreadView,
} from "@/db/comments";
import { listVersions } from "@/db/decks";
import { cleanBody, cleanSpot } from "./body";
import type { CommentActor } from "./rules";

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
};

export type CommentsResult =
  | { ok: true; view: CommentsView; noteId?: string }
  | { ok: false; error: string };

type Extra = { visitId?: string | null };

export const COMMENT_ERRORS: Record<
  CommentErrorCode | "invalid" | "invalid_spot" | "failed",
  string
> = {
  invalid: "Write 1 to 2000 characters.",
  invalid_spot: "Pick a spot on the slide.",
  failed: "Could not save the comment. Try again.",
  not_found: "This comment is gone.",
  forbidden: "You can't change this comment.",
};

const MAX_SLIDE_KEY = 200;

class InvalidInput extends Error {}
class InvalidSpot extends Error {}

function versionIdOf(db: Db, deckId: string, number: number): string | null {
  return listVersions(db, deckId).find((v) => v.number === number)?.id ?? null;
}

// opts is accepted now so callers need no change when plan 3 adds `older`.
export function commentsView(
  db: Db,
  actor: CommentActor,
  deckId: string,
  version: number,
  _opts?: { olderAsText?: boolean },
): CommentsView | null {
  const versionId = versionIdOf(db, deckId, version);
  if (!versionId) return null;
  return {
    version,
    threads: listThreads(db, actor, deckId, versionId),
    elsewhere: openThreadsElsewhere(db, actor, deckId, versionId),
  };
}

function requireBody(input: unknown): string {
  const body = cleanBody(input);
  if (body === null) throw new InvalidInput();
  return body;
}

function requireSpot(input: unknown): Spot {
  const raw = (input ?? {}) as Record<string, unknown>;
  const point = cleanSpot(raw.x, raw.y);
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
      return insertThread(db, actor, deckId, versionId, spot, body, extra, now)
        .id;
    }
    case "reply": {
      const body = requireBody(change.body);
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
  if (error instanceof CommentError) return COMMENT_ERRORS[error.code];
  console.error("Could not change a comment:", error);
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
    const view = commentsView(db, actor, deckId, version);
    if (!view) throw new CommentError("not_found");
    return noteId ? { ok: true, view, noteId } : { ok: true, view };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

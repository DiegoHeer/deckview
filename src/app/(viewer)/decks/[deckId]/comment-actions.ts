"use server";

import { getDb } from "@/db/client";
import { deckAccess } from "@/db/decks";
import {
  applyCommentChange,
  COMMENT_ERRORS,
  type CommentChange,
  type CommentsResult,
  commentsView,
} from "@/lib/comments/service";
import { requireUser } from "@/lib/session";

async function teamActor(deckId: string) {
  const user = await requireUser();
  return {
    kind: "user",
    userId: user.id,
    access: deckAccess(getDb(), deckId, user.id),
  } as const;
}

export async function loadCommentsAction(
  deckId: string,
  version: number,
): Promise<CommentsResult> {
  const id = String(deckId);
  const actor = await teamActor(id);
  const view = actor.access
    ? commentsView(getDb(), actor, id, Number(version))
    : null;
  return view
    ? { ok: true, view }
    : { ok: false, error: COMMENT_ERRORS.not_found };
}

export async function changeCommentAction(
  deckId: string,
  version: number,
  change: CommentChange,
): Promise<CommentsResult> {
  const id = String(deckId);
  const actor = await teamActor(id);
  return applyCommentChange(getDb(), actor, id, Number(version), change);
}

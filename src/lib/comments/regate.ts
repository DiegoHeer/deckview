import type { CommentsResult } from "./service";

// Client-safe: the panel recognises the refusal by this text, which the
// server sends when the gate cookie no longer carries an email.
export const REGATE_ERROR = "Enter your email again to comment.";

export function isRegateRefusal(result: CommentsResult): boolean {
  return !result.ok && result.error === REGATE_ERROR;
}

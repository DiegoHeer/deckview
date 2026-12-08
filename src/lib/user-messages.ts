import type { UserErrorCode } from "@/db/users";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

const MESSAGES: Record<UserErrorCode, string> = {
  invalid_email: "Enter a valid email address",
  already_exists: "Already in DeckView",
  last_admin: "DeckView needs at least one admin",
  self: "You cannot change your own account here",
  not_found: "This person is no longer in DeckView",
};

export function userErrorMessage(code: UserErrorCode): string {
  return MESSAGES[code];
}

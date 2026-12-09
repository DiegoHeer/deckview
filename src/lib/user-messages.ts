import type { UserErrorCode } from "@/db/users";

const MESSAGES: Record<UserErrorCode, string> = {
  invalid_email: "Enter a valid email address",
  already_exists: "Already in DeckView",
  last_admin: "DeckView needs at least one admin",
  self: "You cannot change your own account here",
  not_found: "This user is no longer in DeckView",
};

export function userErrorMessage(code: UserErrorCode): string {
  return MESSAGES[code];
}

export function inviteMessage(email: string, emailed: boolean): string {
  return emailed
    ? `Invite emailed to ${email}`
    : `Invited ${email}. Send them the sign-in link.`;
}

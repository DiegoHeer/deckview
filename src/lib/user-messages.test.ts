import { describe, expect, it } from "vitest";
import { inviteMessage, userErrorMessage } from "./user-messages";

describe("inviteMessage", () => {
  it("says the invite was emailed", () => {
    expect(inviteMessage("ann@example.com", true)).toBe(
      "Invite emailed to ann@example.com",
    );
  });

  it("asks the admin to send the link when no email went out", () => {
    expect(inviteMessage("ann@example.com", false)).toBe(
      "Invited ann@example.com. Send them the sign-in link.",
    );
  });
});

describe("userErrorMessage", () => {
  it.each([
    ["invalid_email", "Enter a valid email address"],
    ["already_exists", "Already in DeckView"],
    ["last_admin", "DeckView needs at least one admin"],
    ["self", "You cannot change your own account here"],
    ["not_found", "This user is no longer in DeckView"],
  ] as const)("explains %s", (code, text) => {
    expect(userErrorMessage(code)).toBe(text);
  });
});

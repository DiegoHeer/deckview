import { describe, expect, it } from "vitest";
import { inviteSentMessage, peopleErrorMessage } from "./people-messages";

describe("peopleErrorMessage", () => {
  it.each([
    ["invalid_email", "Enter a valid email address"],
    ["already_exists", "Already in DeckView"],
    ["last_admin", "DeckView needs at least one admin"],
    ["self", "You cannot change your own account here"],
  ] as const)("explains %s", (code, text) => {
    expect(peopleErrorMessage(code)).toBe(text);
  });
});

describe("inviteSentMessage", () => {
  it("uses the singular for one invite", () => {
    expect(inviteSentMessage(1)).toBe("1 invite sent");
    expect(inviteSentMessage(3)).toBe("3 invites sent");
  });
});

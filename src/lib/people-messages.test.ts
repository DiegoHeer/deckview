import { describe, expect, it } from "vitest";
import { peopleErrorMessage } from "./people-messages";

describe("peopleErrorMessage", () => {
  it.each([
    ["invalid_email", "Enter a valid email address"],
    ["already_exists", "Already in DeckView"],
    ["last_admin", "DeckView needs at least one admin"],
    ["self", "You cannot change your own account here"],
    ["not_found", "This person is no longer in DeckView"],
  ] as const)("explains %s", (code, text) => {
    expect(peopleErrorMessage(code)).toBe(text);
  });
});

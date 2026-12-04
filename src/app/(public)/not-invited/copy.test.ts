import { describe, expect, it } from "vitest";
import { signInFailureCopy } from "./copy";

const failed = {
  title: "Sign-in failed",
  body: "Something went wrong while signing in. Try again.",
};

describe("signInFailureCopy", () => {
  it("explains a missing invite", () => {
    expect(signInFailureCopy("not_invited")).toEqual({
      title: "You are not invited",
      body: "Your account is not on the DeckView list. Ask an admin to invite you.",
    });
  });

  it.each(["state_mismatch", "account_not_linked", undefined])(
    "shows a generic failure for %s",
    (error) => {
      expect(signInFailureCopy(error)).toEqual(failed);
    },
  );
});

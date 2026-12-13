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

  it("explains an unverified email", () => {
    expect(signInFailureCopy("email_not_verified")).toEqual({
      title: "Your email is not verified",
      body: "Verify your email at your sign-in provider, then try again.",
    });
  });

  it.each(["state_mismatch", "account_not_linked", undefined])(
    "shows a generic failure for %s",
    (error) => {
      expect(signInFailureCopy(error)).toEqual(failed);
    },
  );
});

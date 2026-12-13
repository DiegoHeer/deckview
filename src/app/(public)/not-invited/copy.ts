export function signInFailureCopy(error: string | undefined): {
  title: string;
  body: string;
} {
  if (error === "not_invited") {
    return {
      title: "You are not invited",
      body: "Your account is not on the DeckView list. Ask an admin to invite you.",
    };
  }
  if (error === "email_not_verified") {
    return {
      title: "Your email is not verified",
      body: "Verify your email at your sign-in provider, then try again.",
    };
  }
  return {
    title: "Sign-in failed",
    body: "Something went wrong while signing in. Try again.",
  };
}

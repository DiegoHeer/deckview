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
  return {
    title: "Sign-in failed",
    body: "Something went wrong while signing in. Try again.",
  };
}

"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInButton({
  providerName,
  callbackURL = "/",
}: {
  providerName: string;
  callbackURL?: string;
}) {
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "oidc",
        callbackURL,
        newUserCallbackURL: "/onboarding/invite",
        errorCallbackURL: "/not-invited",
      });
      if (error) location.assign("/not-invited");
    } catch {
      setPending(false);
      location.assign("/not-invited");
    }
  }

  return (
    <button
      type="button"
      className="btn btn-primary"
      onClick={signIn}
      disabled={pending}
    >
      {pending ? (
        <>
          <span className="spin" />
          Signing in…
        </>
      ) : (
        `Sign in with ${providerName}`
      )}
    </button>
  );
}

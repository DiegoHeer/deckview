import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthCard, Steps } from "@/components/auth-card";
import { IssuerWarning } from "@/components/issuer-warning";
import { Logo } from "@/components/logo";
import { SignInButton } from "@/components/sign-in-button";
import { getDb } from "@/db/client";
import { isUserTableEmpty } from "@/lib/auth-gate";
import { readAuthEnv } from "@/lib/env";

export default async function OnboardingPage() {
  await connection();
  if (!isUserTableEmpty(getDb())) redirect("/");
  const env = readAuthEnv();
  return (
    <AuthCard>
      <Steps done={1} />
      <Logo size={44} />
      <h1>Welcome to DeckView</h1>
      <p>
        You are the first person here. Sign in with your company account to set
        up DeckView. You will become the admin.
      </p>
      <IssuerWarning issuer={env.issuer} />
      <SignInButton providerName={env.providerName} />
      <span className="text-center font-mono text-xs text-mu">
        {new URL(env.issuer).host} · OpenID Connect
      </span>
    </AuthCard>
  );
}

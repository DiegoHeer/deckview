import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { SignInButton } from "@/components/sign-in-button";
import { getDb } from "@/db/client";
import { isUserTableEmpty, safeNextPath } from "@/lib/auth-gate";
import { readAuthEnv } from "@/lib/env";
import { getSessionUser } from "@/lib/session";

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  await connection();
  if (isUserTableEmpty(getDb())) redirect("/onboarding");
  const { next } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : undefined);
  if (await getSessionUser()) redirect(nextPath);
  return (
    <AuthCard>
      <Logo size={44} />
      <h2>Sign in to DeckView</h2>
      <p>Use your company account.</p>
      <SignInButton
        providerName={readAuthEnv().providerName}
        callbackURL={nextPath}
      />
    </AuthCard>
  );
}

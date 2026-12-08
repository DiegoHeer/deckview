import Link from "next/link";
import { AuthCard, Steps } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { InviteChips } from "./invite-chips";

export default function OnboardingInvitePage() {
  return (
    <AuthCard>
      <Steps done={2} />
      <Logo size={44} />
      <h1>You are the admin</h1>
      <p>
        Invite the people who should use DeckView. They sign in with the same
        SSO. You can do this later under People.
      </p>
      <InviteChips
        skip={
          <Link href="/" className="btn btn-ghost">
            Skip
          </Link>
        }
      />
    </AuthCard>
  );
}

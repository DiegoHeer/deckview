import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { signInFailureCopy } from "./copy";

export default async function NotInvitedPage({
  searchParams,
}: PageProps<"/not-invited">) {
  const { error } = await searchParams;
  const copy = signInFailureCopy(typeof error === "string" ? error : undefined);
  return (
    <AuthCard centered>
      <Logo size={40} />
      <h1>{copy.title}</h1>
      <p>{copy.body}</p>
      <Link href="/sign-in" className="btn btn-secondary">
        Back to sign-in
      </Link>
    </AuthCard>
  );
}

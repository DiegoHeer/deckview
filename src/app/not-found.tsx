import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Page not found" };

// The same page for a deck that is gone and one you may not see: no hint which.
export default function NotFound() {
  return (
    <AuthCard centered>
      <Logo size={40} />
      <h1>Page not found</h1>
      <p>
        The link may be wrong, or the deck was removed or is not shared with
        you.
      </p>
      <Link href="/" className="btn btn-secondary">
        Back to your workspace
      </Link>
    </AuthCard>
  );
}

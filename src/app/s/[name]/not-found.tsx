import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Page not found" };

// Visitors of a public link have no workspace to go back to.
export default function LinkNotFound() {
  return (
    <AuthCard centered>
      <Logo size={40} />
      <h1>Page not found</h1>
      <p>Check the link with the person who sent it.</p>
    </AuthCard>
  );
}

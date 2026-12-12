"use client";

import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AuthCard centered>
      <Logo size={40} />
      <h1>Something went wrong</h1>
      <p>Try again. If it keeps happening, tell your admin.</p>
      {error.digest && (
        <p className="font-mono text-xs text-mu">
          Error code: <span className="select-all">{error.digest}</span>
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="btn btn-secondary">
          Back to your workspace
        </Link>
      </div>
    </AuthCard>
  );
}

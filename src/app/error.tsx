"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { reportClientError } from "@/lib/client-errors/report";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // With a digest the server failed and has logged it already.
  useEffect(() => {
    if (!error.digest) reportClientError("error-page", error);
  }, [error]);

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

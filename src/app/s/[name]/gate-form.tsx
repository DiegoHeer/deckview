"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { passGateAction } from "./actions";

export function GateForm({ name }: { name: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const result = await passGateAction(name, { email });
        if (!result.ok) return setError(result.error);
        router.refresh();
      } catch {
        setError("Something went wrong. Try again.");
      }
    });
  };

  return (
    <form noValidate onSubmit={submit} className="flex w-full flex-col gap-2.5">
      <input
        type="email"
        className="inp"
        placeholder="you@company.com"
        aria-label="Your email"
        aria-invalid={error !== null}
        aria-describedby={error ? "gate-error" : undefined}
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {error && (
        <small id="gate-error" role="alert" className="text-[13px] text-bad">
          {error}
        </small>
      )}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        View deck
      </button>
    </form>
  );
}

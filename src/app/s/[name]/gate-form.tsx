"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { passGateAction } from "./actions";

export type GateAsk = { email: boolean; password: boolean };

export function GateForm({ name, ask }: { name: string; ask: GateAsk }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const result = await passGateAction(name, { email, password });
        if (result.ok) return router.refresh();
        setError(result.error);
        setPassword("");
        // The owner may have changed the gates: show the fields asked now.
        router.refresh();
      } catch {
        setError("Something went wrong. Try again.");
      }
    });
  };

  const errorProps = {
    "aria-invalid": error !== null,
    "aria-describedby": error ? "gate-error" : undefined,
  };

  return (
    <form noValidate onSubmit={submit} className="flex w-full flex-col gap-2.5">
      {ask.email && (
        <input
          type="email"
          className="inp"
          placeholder="you@company.com"
          aria-label="Your email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          {...errorProps}
        />
      )}
      {ask.password && (
        <input
          type="password"
          className="inp"
          placeholder="Password"
          aria-label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          {...errorProps}
        />
      )}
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

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { GateAsk } from "@/lib/public-view";
import { passGateAction, sendGateCodeAction } from "./actions";

const RESEND_WAIT_S = 30;
const FAILED = "Something went wrong. Try again.";

type Props = { name: string; title: string; prompt: string; ask: GateAsk };

export function GateForm({ name, title, prompt, ask }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sendCode = async () => {
    const result = await sendGateCodeAction(name, { email, password });
    if (result.ok) setSentTo(result.email);
    return result;
  };

  const enter = async () => {
    const result = await passGateAction(name, { email, password });
    if (result.ok) router.refresh();
    return result;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const result = await (ask.verify ? sendCode() : enter());
        if (result.ok) return setError(null);
        setError(result.error);
        if (!ask.verify) setPassword("");
        // The owner may have changed the gates: show the fields asked now.
        router.refresh();
      } catch {
        setError(FAILED);
      }
    });
  };

  if (sentTo !== null) {
    return (
      <CodeStep
        name={name}
        email={sentTo}
        password={password}
        onUseAnotherEmail={() => setSentTo(null)}
      />
    );
  }

  return (
    <>
      <h1>{title}</h1>
      <p>{prompt}</p>
      <form
        noValidate
        onSubmit={submit}
        className="flex w-full flex-col gap-2.5"
      >
        {ask.email && (
          <input
            type="email"
            className="inp"
            placeholder="you@company.com"
            aria-label="Your email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            {...errorProps(error)}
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
            {...errorProps(error)}
          />
        )}
        <GateError error={error} />
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {ask.verify ? "Send code" : "View deck"}
        </button>
      </form>
    </>
  );
}

function CodeStep({
  name,
  email,
  password,
  onUseAnotherEmail,
}: {
  name: string;
  email: string;
  password: string;
  onUseAnotherEmail: () => void;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_WAIT_S);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (wait <= 0) return;
    const tick = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(tick);
  }, [wait]);

  const run = (action: () => Promise<void>) =>
    startTransition(async () => {
      try {
        await action();
      } catch {
        setError(FAILED);
      }
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const result = await passGateAction(name, { email, password, code });
      if (result.ok) return router.refresh();
      setError(result.error);
      setCode("");
      router.refresh();
    });
  };

  const resend = () =>
    run(async () => {
      const result = await sendGateCodeAction(name, { email, password });
      setError(result.ok ? null : result.error);
      if (result.ok) setWait(RESEND_WAIT_S);
    });

  return (
    <>
      <h1>Check your inbox</h1>
      <p>
        We sent a 6-digit code to{" "}
        <b className="font-medium text-ink">{email}</b>.
      </p>
      <form
        noValidate
        onSubmit={submit}
        className="flex w-full flex-col gap-2.5"
      >
        <input
          className="inp h-11 pl-[0.5em] text-center font-mono text-xl tracking-[0.5em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          {...errorProps(error)}
        />
        <GateError error={error} />
        <button type="submit" className="btn btn-primary" disabled={pending}>
          View deck
        </button>
      </form>
      <div className="flex justify-center gap-3.5 text-[13px]">
        <button
          type="button"
          className="cursor-pointer text-ac disabled:cursor-default disabled:text-mu"
          disabled={pending || wait > 0}
          onClick={resend}
        >
          {wait > 0 ? `Send a new code in 0:${pad(wait)}` : "Send a new code"}
        </button>
        <button
          type="button"
          className="cursor-pointer text-ac"
          onClick={onUseAnotherEmail}
        >
          Use another email
        </button>
      </div>
    </>
  );
}

function GateError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <small id="gate-error" role="alert" className="text-[13px] text-bad">
      {error}
    </small>
  );
}

function errorProps(error: string | null) {
  return {
    "aria-invalid": error !== null,
    "aria-describedby": error ? "gate-error" : undefined,
  };
}

function pad(seconds: number): string {
  return String(seconds).padStart(2, "0");
}

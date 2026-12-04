"use client";

import { type FormEvent, type ReactNode, useState, useTransition } from "react";
import { normaliseEmail } from "@/lib/email";
import { sendInvites } from "./actions";

export function InviteChips({ skip }: { skip: ReactNode }) {
  const [draft, setDraft] = useState("");
  const [emails, setEmails] = useState<string[]>([]);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function add(e: FormEvent) {
    e.preventDefault();
    const email = normaliseEmail(draft);
    if (!email) return setInvalid(true);
    setInvalid(false);
    setDraft("");
    if (!emails.includes(email)) setEmails([...emails, email]);
  }

  function send() {
    startTransition(async () => {
      const result = await sendInvites(emails);
      if (result && !result.ok) setError(result.error);
    });
  }

  const count = emails.length;
  return (
    <>
      <form onSubmit={add} className="flex gap-2">
        <input
          type="text"
          inputMode="email"
          aria-label="Email to invite"
          placeholder="name@company.com"
          className={`inp ${invalid ? "inp-error" : ""}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn btn-secondary">
          Add
        </button>
      </form>
      {count > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {emails.map((email) => (
            <li
              key={email}
              className="chip gap-1 border border-bd bg-bg text-mu"
            >
              {email}
              <button
                type="button"
                aria-label="Remove this email"
                title="Remove this email"
                className="cursor-pointer px-0.5"
                onClick={() => setEmails(emails.filter((e) => e !== email))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-[13px] text-bad">{error}</p>}
      <div className="flex justify-end gap-2">
        {skip}
        <button
          type="button"
          className="btn btn-primary"
          disabled={count === 0 || pending}
          onClick={send}
        >
          {count === 1 ? "Send 1 invite" : `Send ${count} invites`}
        </button>
      </div>
    </>
  );
}

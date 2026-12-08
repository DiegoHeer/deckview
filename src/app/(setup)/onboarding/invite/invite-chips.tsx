"use client";

import { type FormEvent, type ReactNode, useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { normaliseEmail } from "@/lib/email";
import { sendInvites } from "./actions";

export function InviteChips({ skip }: { skip: ReactNode }) {
  const [draft, setDraft] = useState("");
  const [emails, setEmails] = useState<string[]>([]);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Adds a typed email to the list; null when it is not a valid email.
  function withDraft(): string[] | null {
    if (draft.trim() === "") return emails;
    const email = normaliseEmail(draft);
    setInvalid(!email);
    if (!email) return null;
    setDraft("");
    const next = emails.includes(email) ? emails : [...emails, email];
    setEmails(next);
    return next;
  }

  function add(e: FormEvent) {
    e.preventDefault();
    withDraft();
  }

  function send() {
    const all = withDraft();
    if (!all || all.length === 0) return;
    startTransition(async () => {
      const result = await sendInvites(all);
      if (result && !result.ok) setError(result.error);
    });
  }

  const typed = normaliseEmail(draft);
  const count = emails.length + (typed && !emails.includes(typed) ? 1 : 0);
  return (
    <>
      <form onSubmit={add} className="flex gap-2">
        <input
          type="text"
          inputMode="email"
          aria-label="Email to invite"
          placeholder="name@company.com"
          className={`inp ${invalid ? "inp-error" : ""}`}
          aria-invalid={invalid}
          aria-describedby={invalid ? "invite-email-error" : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn btn-secondary">
          Add
        </button>
      </form>
      {invalid && (
        <p
          id="invite-email-error"
          role="alert"
          className="text-[13px] text-bad"
        >
          Enter a valid email address
        </p>
      )}
      {emails.length > 0 && (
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
                data-tip="Remove this email"
                className="-mr-1.5 grid size-6 cursor-pointer place-items-center rounded-full hover:bg-sf2"
                onClick={() => setEmails(emails.filter((e) => e !== email))}
              >
                <Icon name="x" size={13} />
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
          disabled={(count === 0 && draft.trim() === "") || pending}
          onClick={send}
        >
          {count === 1 ? "Send 1 invite" : `Send ${count} invites`}
        </button>
      </div>
    </>
  );
}

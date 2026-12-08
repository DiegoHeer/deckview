"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icon";
import { useNotify } from "@/components/toast";
import { usePopupMenu } from "@/components/use-popup-menu";
import type { UserSummary } from "@/db/users";
import type { ActionResult } from "@/lib/user-messages";
import { changeRole, invitePerson, removePerson } from "./actions";

type Notify = (result: ActionResult) => void;

export function PeopleView({
  people,
  meId,
  signInUrl,
}: {
  people: UserSummary[];
  meId: string;
  signInUrl: string;
}) {
  const say = useNotify();
  const notify: Notify = (result) =>
    result.ok ? say(result.message) : say(result.error, true);

  return (
    <>
      <InviteForm onInvited={say} />
      <div className="overflow-visible rounded-lg border border-bd">
        <Row header>
          <span>Name</span>
          <span className="max-[600px]:hidden">Role</span>
          <span>Status</span>
          <span />
        </Row>
        {people.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            isMe={person.id === meId}
            signInUrl={signInUrl}
            notify={notify}
            copied={() => say("Sign-in link copied")}
          />
        ))}
      </div>
    </>
  );
}

function Row({
  header = false,
  children,
}: {
  header?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      data-row
      className={`grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_40px] items-center gap-2.5 px-3.5 py-2.5 max-[600px]:grid-cols-[minmax(0,2fr)_auto_40px] [&+&]:border-t [&+&]:border-bd ${
        header ? "rounded-t-lg bg-sf text-[13px] text-mu" : ""
      }`}
    >
      {children}
    </div>
  );
}

function InviteForm({ onInvited }: { onInvited: (message: string) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await invitePerson(email);
      if (!result.ok) return setError(result.error);
      setError(null);
      setEmail("");
      onInvited(result.message);
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-[520px] flex-col gap-1.5">
      <div className="flex gap-2">
        <input
          type="email"
          aria-label="Email to invite"
          placeholder="name@company.com"
          className={`inp ${error ? "inp-error" : ""}`}
          aria-invalid={error !== null}
          aria-describedby={error ? "invite-error" : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending || !email}
        >
          Invite
        </button>
      </div>
      {error && (
        <p id="invite-error" role="alert" className="text-[13px] text-bad">
          {error}
        </p>
      )}
    </form>
  );
}

function PersonRow({
  person,
  isMe,
  signInUrl,
  notify,
  copied,
}: {
  person: UserSummary;
  isMe: boolean;
  signInUrl: string;
  notify: Notify;
  copied: () => void;
}) {
  const active = person.status === "active";
  return (
    <Row>
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar person={person} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">
            {person.name || person.email}
            {isMe && " (you)"}
          </span>
          {person.name && (
            <span className="truncate text-xs text-mu">{person.email}</span>
          )}
        </span>
      </span>
      <span className="text-sm max-[600px]:hidden">
        {person.role === "admin" ? "Admin" : "Member"}
      </span>
      <span>
        <span
          className={`chip ${active ? "bg-oks text-ok" : "bg-warns text-warn"}`}
          data-tip={active ? "Has signed in" : "Invite sent, not signed in yet"}
        >
          {active ? "Active" : "Invited"}
        </span>
      </span>
      <span>
        {!isMe && (
          <RowMenu
            person={person}
            signInUrl={signInUrl}
            notify={notify}
            copied={copied}
          />
        )}
      </span>
    </Row>
  );
}

function RowMenu({
  person,
  signInUrl,
  notify,
  copied,
}: {
  person: UserSummary;
  signInUrl: string;
  notify: Notify;
  copied: () => void;
}) {
  const { open, setOpen, root, trigger } = usePopupMenu();
  const [, startTransition] = useTransition();
  const who = person.name || person.email;

  function run(action: () => Promise<ActionResult>) {
    setOpen(false);
    startTransition(async () => notify(await action()));
  }

  function remove() {
    const ok = confirm(
      `Remove ${person.email}? Their decks stay, under Decks without an owner.`,
    );
    if (ok) run(() => removePerson(person.id));
  }

  async function copyLink() {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(signInUrl);
      copied();
    } catch {
      // No clipboard API over plain http: let the admin copy it by hand.
      prompt("Copy this sign-in link:", signInUrl);
    }
  }

  const nextRole = person.role === "admin" ? "member" : "admin";

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={`More for ${who}`}
        data-tip="Change role, copy sign-in link or remove"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-[34px] cursor-pointer place-items-center rounded-md hover:bg-sf2"
      >
        <span className="text-mu">
          <Icon name="more" />
        </span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => run(() => changeRole(person.id, nextRole))}
          >
            {nextRole === "admin" ? "Make admin" : "Make member"}
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={copyLink}
          >
            Copy sign-in link
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-item text-bad"
            onClick={remove}
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

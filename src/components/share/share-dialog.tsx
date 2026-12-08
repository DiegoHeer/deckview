"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  inviteAndShareAction,
  loadShare,
  shareDeckAction,
  unshareDeckAction,
} from "@/app/(app)/share-actions";
import { Icon } from "@/components/icon";
import { TabList, useTabs } from "@/components/tabs";
import { useNotify } from "@/components/toast";
import type { Candidate, ShareAccess, SharePerson } from "@/db/shares";
import { deckErrorMessage } from "@/lib/deck-messages";
import { normaliseEmail } from "@/lib/email";
import type { ActionResult } from "@/lib/people-messages";
import { nextIndex } from "@/lib/roving";
import type { ShareView } from "@/lib/share-change";
import { listHint, searchHint } from "@/lib/share-hints";
import { PublicLinkPanel } from "./public-link-panel";

const MAX_OPTIONS = 6;

type Tab = "people" | "link";

const displayName = (p: { name: string; email: string }) => p.name || p.email;

export function ShareDialog({
  deckId,
  title,
  onClose,
}: {
  deckId: string;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // undefined while loading; null when the caller may not share this deck.
  const [view, setView] = useState<ShareView | null>();
  const [invited, setInvited] = useState(false);
  const [tab, setTab] = useState<Tab>("people");
  const tabs = useTabs(tab);
  const [pending, startTransition] = useTransition();
  const notify = useNotify();
  const router = useRouter();

  const reload = useCallback(
    async () => setView(await loadShare(deckId)),
    [deckId],
  );

  useEffect(() => {
    dialog.current?.showModal();
    reload();
  }, [reload]);

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) return notify(result.error, true);
        notify(result.message);
        after?.();
        await reload();
        router.refresh();
      } catch {
        notify("Something went wrong. Try again.", true);
      }
    });
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="share-title"
      className="m-auto w-[min(480px,calc(100vw-32px))] rounded-[10px] border border-bd bg-bg text-ink shadow-pop backdrop:bg-black/40"
    >
      <header className="flex items-start justify-between gap-3 border-b border-bd px-5 py-4">
        <div className="min-w-0">
          <h2 id="share-title" className="truncate text-lg font-semibold">
            Share “{title}”
          </h2>
          <p className="text-[13px] text-mu">
            Links always show the newest version.
          </p>
        </div>
        <button
          type="button"
          className="ib border-transparent"
          aria-label="Close"
          data-tip="Close"
          data-k="Esc"
          onClick={onClose}
        >
          <Icon name="x" />
        </button>
      </header>
      <div className="flex flex-col gap-3 px-5 py-4">
        <TabList label="Share by">
          <button
            type="button"
            {...tabs.tab("people")}
            data-tip="Share with people who use DeckView"
            onClick={() => setTab("people")}
          >
            <Icon name="users" size={14} />
            People
          </button>
          <button
            type="button"
            {...tabs.tab("link")}
            data-tip="A read-only link for anyone, like a customer"
            onClick={() => setTab("link")}
          >
            <Icon name="globe" size={14} />
            Public link
          </button>
        </TabList>
        <div {...tabs.panel} className="flex flex-col gap-3">
          {tab === "link" && <PublicLinkPanel deckId={deckId} />}
          {tab === "people" && view === undefined && (
            <p className="text-mu">Loading…</p>
          )}
          {tab === "people" && view === null && (
            <p>{deckErrorMessage("not_found")}</p>
          )}
          {tab === "people" && view && (
            <>
              <AddPeople
                view={view}
                disabled={pending}
                onPick={(person, clear) =>
                  run(
                    () => shareDeckAction(deckId, person.userId, "view"),
                    clear,
                  )
                }
                onInvite={(email, clear) =>
                  run(
                    () => inviteAndShareAction(deckId, email, "view"),
                    () => {
                      clear();
                      setInvited(true);
                    },
                  )
                }
              />
              {invited && view.signInUrl && (
                <SignInLinkLine url={view.signInUrl} />
              )}
              <ul className="flex flex-col">
                <PersonRow person={view.owner} note="(you)">
                  <span
                    className="chip border border-bd text-mu"
                    data-tip="Only the owner can share or delete"
                  >
                    Owner
                  </span>
                </PersonRow>
                {listHint(view) && (
                  <li className="py-2.5 text-[13px] text-mu">
                    {listHint(view)}
                  </li>
                )}
                {view.shares.map((share) => (
                  <PersonRow key={share.userId} person={share}>
                    <AccessSelect
                      share={share}
                      disabled={pending}
                      onChange={(access) =>
                        run(() =>
                          access === "remove"
                            ? unshareDeckAction(deckId, share.userId)
                            : shareDeckAction(deckId, share.userId, access),
                        )
                      }
                    />
                  </PersonRow>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      <footer className="flex justify-end border-t border-bd px-5 py-3">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </footer>
    </dialog>
  );
}

function AddPeople({
  view,
  disabled,
  onPick,
  onInvite,
}: {
  view: ShareView;
  disabled: boolean;
  // clear empties the field; it runs only when the action worked.
  onPick: (person: Candidate, clear: () => void) => void;
  onInvite: (email: string, clear: () => void) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const matches = matchCandidates(view.candidates, query);
  const newEmail = unknownEmail(view, query);
  const hint = searchHint(view, query, matches.length);
  const listId = useId();
  const optionId = (i: number) => `${listId}-${i}`;
  const clear = () => type("");

  function type(next: string) {
    setQuery(next);
    setActive(-1);
  }

  function submit() {
    if (disabled) return;
    const person = matches[active] ?? matches[0];
    if (person) onPick(person, clear);
    else if (newEmail && view.canInvite) onInvite(newEmail, clear);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      return submit();
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const next = nextIndex(active, matches.length, e.key);
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        className="inp"
        placeholder="Add people by name or email"
        aria-label="Add people"
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        aria-activedescendant={matches[active] ? optionId(active) : undefined}
        value={query}
        readOnly={disabled}
        aria-disabled={disabled}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKey}
      />
      {matches.length > 0 && (
        <div
          id={listId}
          role="listbox"
          aria-label="People"
          className="flex flex-col rounded-md border border-bd p-1"
        >
          {matches.map((person, i) => (
            <button
              key={person.userId}
              id={optionId(i)}
              type="button"
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              className="menu-item flex-col items-start gap-0 aria-selected:bg-sf2"
              onClick={() => !disabled && onPick(person, clear)}
            >
              <span>{displayName(person)}</span>
              {person.name && (
                <small className="text-xs text-mu">{person.email}</small>
              )}
            </button>
          ))}
        </div>
      )}
      {newEmail &&
        (view.canInvite ? (
          <button
            type="button"
            className="btn btn-secondary h-auto min-h-[34px] self-start py-1.5 text-left whitespace-normal [overflow-wrap:anywhere]"
            disabled={disabled}
            onClick={() => onInvite(newEmail, clear)}
          >
            Invite {newEmail} and share
          </button>
        ) : (
          <p className="text-[13px] text-mu">
            Not in DeckView yet. Ask an admin to invite them.
          </p>
        ))}
      {hint && <p className="text-[13px] text-mu">{hint}</p>}
    </div>
  );
}

function PersonRow({
  person,
  note,
  children,
}: {
  person: { name: string; email: string };
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-bd py-2.5 last:border-b-0">
      <span
        aria-hidden="true"
        className="grid size-8 flex-none place-items-center rounded-full bg-sf2 text-xs font-medium uppercase text-mu"
      >
        {displayName(person).slice(0, 2)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate text-sm font-medium">
          {person.name || person.email} {note}
        </b>
        {person.name && (
          <small className="truncate text-xs text-mu">{person.email}</small>
        )}
      </span>
      {children}
    </li>
  );
}

function AccessSelect({
  share,
  disabled,
  onChange,
}: {
  share: SharePerson;
  disabled: boolean;
  onChange: (access: ShareAccess | "remove") => void;
}) {
  return (
    <select
      className="inp w-auto text-sm"
      aria-label={`Access for ${displayName(share)}`}
      data-tip="View only, or also upload new versions"
      value={share.access}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as ShareAccess | "remove")}
    >
      <option value="view">Can view</option>
      <option value="upload">Can upload versions</option>
      <option value="remove">Remove</option>
    </select>
  );
}

function SignInLinkLine({ url }: { url: string }) {
  const notify = useNotify();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      notify("Sign-in link copied");
    } catch {
      // No clipboard API over plain http: let the owner copy it by hand.
      prompt("Copy this sign-in link:", url);
    }
  }

  return (
    <p className="flex items-center justify-between gap-2 rounded-md bg-sf2 px-3 py-2 text-[13px]">
      Send them the sign-in link.
      <button type="button" className="btn btn-secondary" onClick={copy}>
        Copy sign-in link
      </button>
    </p>
  );
}

function matchCandidates(candidates: Candidate[], query: string): Candidate[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return candidates
    .filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(q))
    .slice(0, MAX_OPTIONS);
}

function unknownEmail(view: ShareView, query: string): string | null {
  const email = normaliseEmail(query);
  if (!email) return null;
  const known = [view.owner, ...view.shares, ...view.candidates];
  return known.some((p) => p.email === email) ? null : email;
}

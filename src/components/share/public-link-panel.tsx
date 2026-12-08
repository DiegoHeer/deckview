"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  checkLinkNameAction,
  createLinkAction,
  loadLink,
  renameLinkAction,
  revokeLinkAction,
  setLinkOptionsAction,
} from "@/app/(app)/link-actions";
import { Icon } from "@/components/icon";
import { useNotify } from "@/components/toast";
import { deckErrorMessage } from "@/lib/deck-messages";
import type {
  LinkOptionsInput,
  NameCheck,
  PublicLinkInfo,
} from "@/lib/link-change";
import {
  defaultExpiry,
  expiryDay,
  expiryFromDay,
  firstExpiryDay,
} from "@/lib/link-expiry";
import { normaliseLinkName } from "@/lib/link-name";
import type { ActionResult } from "@/lib/people-messages";

const CHECK_DELAY_MS = 300;

type Run = (action: () => Promise<ActionResult>, after?: () => void) => void;

export function PublicLinkPanel({ deckId }: { deckId: string }) {
  // undefined while loading; null when the caller may not share this deck.
  const [view, setView] = useState<{ link: PublicLinkInfo | null } | null>();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const notify = useNotify();
  const router = useRouter();

  const reload = useCallback(
    async () => setView(await loadLink(deckId)),
    [deckId],
  );

  useEffect(() => {
    reload().catch(() => setFailed(true));
  }, [reload]);

  const run: Run = (action, after) =>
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

  if (failed) {
    return <p>Could not load the public link. Close this and try again.</p>;
  }
  if (view === undefined) return <p className="text-mu">Loading…</p>;
  if (view === null) return <p>{deckErrorMessage("not_found")}</p>;
  if (!view.link) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border-[1.5px] border-dashed border-bd2 p-6 text-center">
        <Icon name="globe" />
        <b className="font-medium">No public link yet</b>
        <small className="text-[13px] text-mu">
          Anyone with the link can view. Read only.
        </small>
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() => run(() => createLinkAction(deckId))}
        >
          Create public link
        </button>
      </div>
    );
  }

  const { link } = view;
  const setOptions = (options: LinkOptionsInput) =>
    run(() => setLinkOptionsAction(deckId, options));

  return (
    <div className="flex flex-col gap-3">
      <LinkAddress link={link} />
      <NameField
        key={link.name}
        deckId={deckId}
        saved={link.name}
        disabled={pending}
        run={run}
      />
      <div className="rounded-md border border-bd px-3">
        <Switch
          label="Ask for email"
          hint="Viewers enter an email before the deck opens"
          on={link.requireEmail}
          disabled={pending}
          onChange={(requireEmail) => setOptions({ requireEmail })}
        />
        <Switch
          label="Allow download"
          hint="Show the download button"
          on={link.allowDownload}
          disabled={pending}
          onChange={(allowDownload) => setOptions({ allowDownload })}
        />
        <Switch
          label="Allow older versions"
          hint="Viewers can switch between versions"
          on={link.allowOldVersions}
          disabled={pending}
          onChange={(allowOldVersions) => setOptions({ allowOldVersions })}
        />
        <Switch
          label="Expires"
          hint={expiryHint(link.expiresAt)}
          on={link.expiresAt !== null}
          disabled={pending}
          onChange={(on) =>
            setOptions({ expiresAt: on ? defaultExpiry() : null })
          }
        >
          {link.expiresAt !== null && (
            <ExpiryDate
              key={link.expiresAt}
              saved={link.expiresAt}
              disabled={pending}
              onSave={(expiresAt) => setOptions({ expiresAt })}
            />
          )}
        </Switch>
      </div>
      <div>
        <button
          type="button"
          className="btn btn-ghost text-bad"
          data-tip="Turn the link off. It stops working right away"
          disabled={pending}
          onClick={() => run(() => revokeLinkAction(deckId))}
        >
          Revoke link
        </button>
      </div>
    </div>
  );
}

function expiryHint(expiresAt: number | null): string {
  if (expiresAt === null) return "Never expires";
  if (expiresAt <= Date.now()) {
    return `Expired on ${expiryDay(expiresAt)}. Pick a new date to turn it on again`;
  }
  return "The link stops after this day";
}

// Saves on blur or Enter, not per keystroke: typing a year passes through
// dates like 0002-01-15 that must not be sent.
function ExpiryDate({
  saved,
  disabled,
  onSave,
}: {
  saved: number;
  disabled: boolean;
  onSave: (expiresAt: number) => void;
}) {
  const [day, setDay] = useState(expiryDay(saved));

  const save = () => {
    const expiresAt = expiryFromDay(day);
    if (expiresAt === null || day === expiryDay(saved) || disabled) return;
    onSave(expiresAt);
  };

  return (
    <input
      type="date"
      className="inp mb-2.5 w-auto"
      aria-label="Expiry date"
      min={firstExpiryDay()}
      value={day}
      readOnly={disabled}
      onChange={(e) => setDay(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        save();
      }}
    />
  );
}

function LinkAddress({ link }: { link: PublicLinkInfo }) {
  const notify = useNotify();

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url);
      notify("Link copied");
    } catch {
      // No clipboard API over plain http: let the owner copy it by hand.
      prompt("Copy this link:", link.url);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div
        role="img"
        aria-label="QR code"
        data-tip="Scan with a phone camera to open the deck"
        className="size-[88px] flex-none rounded-md border border-bd bg-white p-[5px] [&>svg]:size-full"
        // The SVG is made on the server from our own URL.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted server output
        dangerouslySetInnerHTML={{ __html: link.qrSvg }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex h-9 overflow-hidden rounded-md border border-bd has-[input:focus-visible]:border-ac has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ac/20">
          <input
            readOnly
            aria-label="Link address"
            className="min-w-0 flex-1 bg-transparent px-2.5 font-mono text-sm text-ac outline-none"
            value={link.url}
            onFocus={(e) => e.target.select()}
          />
          <button
            type="button"
            className="flex items-center gap-1.5 border-l border-bd bg-sf2 px-3 text-[13px] font-medium"
            data-tip="Copy the link to paste anywhere"
            onClick={copy}
          >
            <Icon name="copy" size={14} />
            Copy
          </button>
        </div>
        <small className="text-[13px] text-mu">
          Type it on any computer, or scan it with a phone.{" "}
          <a
            href={link.url}
            target="_blank"
            rel="noopener"
            className="text-ac hover:underline"
          >
            Open as a viewer
          </a>
        </small>
      </div>
    </div>
  );
}

function NameField({
  deckId,
  saved,
  disabled,
  run,
}: {
  deckId: string;
  saved: string;
  disabled: boolean;
  run: Run;
}) {
  const [name, setName] = useState(saved);
  const [check, setCheck] = useState<NameCheck | null>(null);
  const changed = name !== saved;

  useEffect(() => {
    setCheck(null);
    if (!changed) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await checkLinkNameAction(deckId, name).catch(
        (): NameCheck => ({
          ok: false,
          error: "Could not check the name. Try again.",
        }),
      );
      if (!stale) setCheck(result);
    }, CHECK_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [deckId, name, changed]);

  const save = () => {
    if (check?.ok && !disabled) run(() => renameLinkAction(deckId, name));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <label className="flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-md border border-bd focus-within:border-ac">
          <span className="pl-2.5 font-mono text-sm text-mu">/s/</span>
          <input
            className="h-full min-w-0 flex-1 bg-transparent pr-2.5 font-mono text-sm outline-none"
            aria-label="Link name"
            value={name}
            readOnly={disabled}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setName(normaliseLinkName(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              save();
            }}
          />
        </label>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!changed || !check?.ok || disabled}
          onClick={save}
        >
          Save name
        </button>
      </div>
      {changed && (
        <p className="text-[13px]" aria-live="polite">
          {check === null ? (
            <span className="text-mu">Checking…</span>
          ) : check.ok ? (
            <span className="text-ok">Available</span>
          ) : (
            <span className="text-bad">{check.error}</span>
          )}{" "}
          <span className="text-mu">
            The old link stops working right away.
          </span>
        </p>
      )}
    </div>
  );
}

function Switch({
  label,
  hint,
  on,
  disabled,
  onChange,
  children,
}: {
  label: string;
  hint: string;
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="border-b border-bd last:border-b-0">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        className="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
        onClick={() => onChange(!on)}
      >
        <span className="flex flex-col">
          <b className="text-sm font-medium">{label}</b>
          <small className="text-[13px] text-mu">{hint}</small>
        </span>
        <span className="tg" aria-hidden="true" />
      </button>
      {children}
    </div>
  );
}

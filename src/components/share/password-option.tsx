"use client";

import { useState } from "react";
import { setLinkPasswordAction } from "@/app/(app)/link-actions";
import { copyText } from "@/components/share/copy-text";
import { Switch } from "@/components/share/option-switch";
import { useNotify } from "@/components/toast";
import type { ActionResult } from "@/lib/action-result";
import { formatWhen } from "@/lib/format";
import { passwordError, suggestPassword } from "@/lib/password-rules";

type Run = (action: () => Promise<ActionResult>, after?: () => void) => void;

// The password is shown only while the owner sets it: the server keeps a
// hash, so a saved password cannot be shown again.
export function PasswordOption({
  deckId,
  setAt,
  disabled,
  run,
}: {
  deckId: string;
  setAt: number | null;
  disabled: boolean;
  run: Run;
}) {
  // null while the owner is not typing a new password.
  const [draft, setDraft] = useState<string | null>(null);
  const save = (password: string | null) =>
    run(
      () => setLinkPasswordAction(deckId, password),
      () => setDraft(null),
    );

  const toggle = (on: boolean) => {
    if (on) return setDraft(suggestPassword());
    setDraft(null);
    if (setAt !== null) save(null);
  };

  return (
    <Switch
      label="Ask for password"
      hint={
        setAt === null
          ? "Viewers enter a password before the deck opens"
          : `Password set · ${formatWhen(new Date(setAt), new Date())}`
      }
      on={setAt !== null || draft !== null}
      disabled={disabled}
      onChange={toggle}
    >
      {draft !== null ? (
        <PasswordEditor
          value={draft}
          disabled={disabled}
          onChange={setDraft}
          onSave={() => save(draft)}
          onCancel={setAt === null ? undefined : () => setDraft(null)}
        />
      ) : (
        setAt !== null && (
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-sm text-mu" aria-hidden="true">
              ••••••••
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={disabled}
              onClick={() => setDraft(suggestPassword())}
            >
              Change password
            </button>
          </div>
        )
      )}
    </Switch>
  );
}

function PasswordEditor({
  value,
  disabled,
  onChange,
  onSave,
  onCancel,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel?: () => void;
}) {
  const notify = useNotify();
  const error = passwordError(value);

  return (
    <div className="mb-2.5 flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          className={`inp font-mono text-sm ${error ? "inp-error" : ""}`}
          aria-label="Link password"
          aria-invalid={error !== null}
          aria-describedby={error ? "link-password-error" : undefined}
          value={value}
          readOnly={disabled}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (!error && !disabled) onSave();
          }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          data-tip="Make a new random password"
          disabled={disabled}
          onClick={() => onChange(suggestPassword())}
        >
          Generate
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={disabled}
          onClick={() =>
            copyText(
              value,
              { copied: "Password copied", prompt: "Copy this password:" },
              notify,
            )
          }
        >
          Copy
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        {error ? (
          <small id="link-password-error" className="text-[13px] text-bad">
            {error}
          </small>
        ) : (
          <small className="text-[13px] text-mu">
            Copy it before you save.
          </small>
        )}
        <span className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={disabled}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={disabled || error !== null}
            onClick={onSave}
          >
            Save
          </button>
        </span>
      </div>
    </div>
  );
}

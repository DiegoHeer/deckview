"use client";

import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useNotify } from "@/components/toast";
import { renameDeckAction } from "./deck-actions";

export function RenameDialog({
  deckId,
  title,
  onClose,
}: {
  deckId: string;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const notify = useNotify();

  useEffect(() => {
    dialog.current?.showModal();
    input.current?.select();
  }, []);

  function save(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    startTransition(async () => {
      const result = await renameDeckAction(deckId, value);
      if (!result.ok) return setError(result.error);
      notify(result.message);
      onClose();
    });
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="rename-title"
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-[10px] border border-bd bg-bg p-6 text-ink shadow-pop backdrop:bg-black/40"
    >
      <form onSubmit={save} className="flex flex-col gap-3.5">
        <h2 id="rename-title" className="text-lg font-semibold">
          Rename deck
        </h2>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          Title
          <input
            ref={input}
            className={`inp ${error ? "inp-error" : ""}`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "rename-error" : undefined}
          />
        </label>
        {error && (
          <p id="rename-error" role="alert" className="text-[13px] text-bad">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}

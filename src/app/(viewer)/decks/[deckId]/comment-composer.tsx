"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";

const MAX_LENGTH = 2000;

export function CommentComposer({
  placeholder = "Write a comment…",
  submitLabel = "Post",
  initial = "",
  onChange,
  onSubmit,
  onCancel,
}: {
  placeholder?: string;
  submitLabel?: string;
  initial?: string;
  onChange?: (body: string) => void;
  onSubmit: (body: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [pending, setPending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const empty = body.trim() === "";

  useEffect(() => field.current?.focus(), []);

  const submit = async () => {
    if (empty || pending) return;
    setPending(true);
    const saved = await onSubmit(body);
    // A saved note closes the composer; only a failed one keeps its text on screen.
    if (!saved) setPending(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="ccomposer">
      <textarea
        ref={field}
        value={body}
        maxLength={MAX_LENGTH}
        rows={3}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => {
          setBody(e.target.value);
          onChange?.(e.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      <div className="ccomposer-acts">
        <button
          type="button"
          className="btn btn-primary"
          disabled={empty || pending}
          onClick={submit}
        >
          {submitLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

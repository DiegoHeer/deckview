"use client";

import { useState } from "react";
import type { ThreadView } from "@/db/comments";
import type { CommentChange } from "@/lib/comments/service";
import { isControlClick } from "@/lib/comments/ui-rules";
import { CommentComposer } from "./comment-composer";
import { CommentNote } from "./comment-note";
import { colourStyle } from "./pin-layer";

export type RunChange = (change: CommentChange) => Promise<boolean>;

export function CommentThread({
  thread,
  active,
  onAnotherSlide,
  textOnly = false,
  onSelect,
  run,
}: {
  thread: ThreadView;
  active: boolean;
  onAnotherSlide: boolean;
  textOnly?: boolean;
  onSelect: () => void;
  run: RunChange;
}) {
  const [replying, setReplying] = useState(false);

  const reply = async (body: string) => {
    const saved = await run({ kind: "reply", threadId: thread.id, body });
    if (saved) setReplying(false);
    return saved;
  };
  const toggleResolved = () =>
    run({ kind: "resolve", threadId: thread.id, resolved: !thread.resolved });

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the pin and the number are the keyboard path to a thread
    // biome-ignore lint/a11y/noStaticElementInteractions: selecting a thread by clicking its card
    <div
      id={threadElementId(thread.id)}
      className={threadClass(thread, active)}
      onClick={(e) => !isControlClick(e.target) && onSelect()}
    >
      {textOnly ? (
        <small className="cver">
          v{thread.versionNumber} #{thread.number}
        </small>
      ) : (
        <span className="cnum" style={colourStyle(thread.colour)}>
          {thread.number}
        </span>
      )}
      <div className="cthread-main">
        <CommentNote note={thread} run={run} />
        {thread.replies.map((note) => (
          <div key={note.id} className="creply">
            <CommentNote note={note} run={run} />
          </div>
        ))}
        {onAnotherSlide && (
          <p className="cother">On another slide of the deck</p>
        )}
        {replying ? (
          <CommentComposer
            placeholder="Write a reply…"
            submitLabel="Reply"
            onSubmit={reply}
            onCancel={() => setReplying(false)}
          />
        ) : (
          <div className="cacts">
            <button type="button" onClick={() => setReplying(true)}>
              Reply
            </button>
            {thread.canResolve && (
              <button type="button" onClick={toggleResolved}>
                {thread.resolved ? "Reopen" : "Resolve"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function threadElementId(id: string): string {
  return `thread-${id}`;
}

function threadClass(thread: ThreadView, active: boolean): string {
  const classes = ["cthread"];
  if (active) classes.push("on");
  if (thread.resolved) classes.push("resolved");
  return classes.join(" ");
}

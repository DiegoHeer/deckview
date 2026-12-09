"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { LocalTime } from "@/components/local-time";
import { usePopupMenu } from "@/components/use-popup-menu";
import type { NoteView } from "@/db/comments";
import { CommentComposer } from "./comment-composer";
import { colourStyle } from "./pin-layer";

type Run = (change: Change) => Promise<boolean>;
type Change =
  | { kind: "edit"; noteId: string; body: string }
  | { kind: "delete"; noteId: string };

export function CommentNote({ note, run }: { note: NoteView; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menu = usePopupMenu();
  const hasMenu = note.body !== null && (note.canEdit || note.canDelete);

  const save = async (body: string) => {
    const saved = await run({ kind: "edit", noteId: note.id, body });
    if (saved) setEditing(false);
    return saved;
  };
  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await run({ kind: "delete", noteId: note.id });
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  };
  const choose = (action: () => void) => () => {
    menu.setOpen(false);
    action();
  };

  return (
    <div className="cnote">
      <div className="cwho">
        <span className="cdot" style={colourStyle(note.colour)} />
        <b>{note.authorName}</b>
        {note.guest && <GuestChip verified={note.verified} />}
        <small>
          <LocalTime date={new Date(note.createdAt)} />
        </small>
        {note.edited && <small>edited</small>}
        {hasMenu && (
          <div ref={menu.root} className="cmore">
            <button
              ref={menu.trigger}
              type="button"
              className="ib"
              aria-label="Comment actions"
              aria-haspopup="menu"
              aria-expanded={menu.open}
              onClick={() => menu.setOpen(!menu.open)}
            >
              <Icon name="more" />
            </button>
            {menu.open && (
              <div className="menu" role="menu">
                {note.canEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={choose(() => setEditing(true))}
                  >
                    Edit
                  </button>
                )}
                {note.canDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={choose(() => setConfirming(true))}
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {editing && note.body !== null ? (
        <CommentComposer
          initial={note.body}
          submitLabel="Save"
          onSubmit={save}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <p className={note.body === null ? "cbody gone" : "cbody"}>
          {note.body ?? "Comment deleted"}
        </p>
      )}
      {confirming && (
        <div className="cconfirm" role="alert">
          <span>Delete this comment?</span>
          <button
            type="button"
            className="btn btn-primary"
            disabled={deleting}
            onClick={remove}
          >
            Delete
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function GuestChip({ verified }: { verified: boolean }) {
  return (
    <span className="chip cchip">
      {verified ? "guest" : "guest · not verified"}
    </span>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { useNotify } from "@/components/toast";
import { usePopupMenu } from "@/components/use-popup-menu";
import type { WorkspaceDeck } from "@/db/decks";
import { deleteConfirmText } from "@/lib/deck-messages";
import { deleteDeckAction } from "./deck-actions";
import { RenameDialog } from "./rename-dialog";

export function DeckMenu({ deck }: { deck: WorkspaceDeck }) {
  const { open, setOpen, root, trigger } = usePopupMenu();
  const [renaming, setRenaming] = useState(false);
  const [, startTransition] = useTransition();
  const notify = useNotify();
  const isOwner = deck.access === "owner";

  function remove() {
    setOpen(false);
    if (!confirm(deleteConfirmText(deck.title))) return;
    startTransition(async () => {
      const result = await deleteDeckAction(deck.id);
      if (result.ok) notify(result.message);
      else notify(result.error, true);
    });
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        className="ib size-[30px] shadow-pop"
        aria-label="More"
        data-tip="Rename or delete"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div className="menu w-40" role="menu">
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setOpen(false);
              setRenaming(true);
            }}
          >
            Rename
          </button>
          {isOwner && (
            <button
              type="button"
              role="menuitem"
              className="menu-item text-bad"
              onClick={remove}
            >
              Delete
            </button>
          )}
        </div>
      )}
      {renaming && (
        <RenameDialog
          deckId={deck.id}
          title={deck.title}
          onClose={() => setRenaming(false)}
        />
      )}
    </div>
  );
}

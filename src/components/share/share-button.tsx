"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { ShareDialog } from "./share-dialog";

export function ShareButton({
  deckId,
  title,
  className = "ib",
}: {
  deckId: string;
  title: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label="Share"
        data-tip="Share with your team or by public link"
        onClick={() => setOpen(true)}
      >
        <Icon name="share" />
      </button>
      {open && (
        <ShareDialog
          deckId={deckId}
          title={title}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

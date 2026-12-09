"use client";

import { Icon } from "@/components/icon";

export function CommentsButton({
  open,
  count,
  onClick,
}: {
  open: boolean;
  count: number | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="cbtn"
      aria-label="Comments"
      aria-pressed={open}
      data-tip="Comments on this version"
      data-k="C"
      onClick={onClick}
    >
      <Icon name="comment" />
      <span className="hide-sm">Comments</span>
      {count !== null && count > 0 && <i>{count}</i>}
    </button>
  );
}

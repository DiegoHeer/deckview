"use client";

import { Icon } from "@/components/icon";
import type { WorkspaceDeck } from "@/db/decks";
import { formatWhen } from "@/lib/format";

export function DeckCard({ deck }: { deck: WorkspaceDeck }) {
  const kind = deck.kind.toUpperCase();
  return (
    <article className="deck relative overflow-hidden rounded-lg border border-bd bg-bg transition-colors hover:border-bd2">
      <div className="grid aspect-video place-items-center border-b border-bd bg-sf2 font-mono text-sm tracking-widest text-mu">
        {kind}
      </div>
      <div className="flex flex-col gap-1.5 px-3 py-2.5">
        <strong className="truncate text-sm font-medium">{deck.title}</strong>
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate font-mono text-xs text-mu">
            {kind} ·{" "}
            {deck.access === "owner" ? (
              <time
                dateTime={deck.updatedAt.toISOString()}
                suppressHydrationWarning
              >
                {formatWhen(deck.updatedAt, new Date())}
              </time>
            ) : (
              `from ${deck.ownerName ?? "someone removed"}`
            )}
          </span>
          <span className="flex gap-1">
            {deck.shareCount > 0 && (
              <span
                className="chip gap-1 border border-bd text-mu"
                title={`Shared with ${deck.shareCount} ${deck.shareCount === 1 ? "person" : "people"}`}
              >
                <Icon name="users" size={13} />
                {deck.shareCount}
              </span>
            )}
            <span
              className="chip chip-cur"
              title="Current version. Links always show this one"
            >
              v{deck.version}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}

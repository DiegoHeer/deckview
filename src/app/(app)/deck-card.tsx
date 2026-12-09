"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { LocalTime } from "@/components/local-time";
import { ShareButton } from "@/components/share/share-button";
import { useUpload } from "@/components/upload/upload-provider";
import type { WorkspaceDeck } from "@/db/decks";
import { canSeeAnalytics } from "@/lib/analytics-format";
import { thumbnailUrl } from "@/lib/thumbnail/url";
import { DeckMenu } from "./deck-menu";

// z-40 lifts the card above the drop overlay (z-30), so the overlay's tint does not cover it.
const DROP_SPOTLIGHT =
  "z-40 border-2 border-ac shadow-[0_0_0_4px_color-mix(in_srgb,var(--ac)_30%,transparent),0_8px_24px_rgb(0_0_0/0.18)] motion-safe:-translate-y-[3px] motion-safe:scale-[1.04]";

export function DeckCard({ deck }: { deck: WorkspaceDeck }) {
  const { pick, dropDeckId } = useUpload();
  const kind = deck.kind.toUpperCase();
  const canUpload = deck.access === "owner" || deck.access === "upload";
  const nextVersion = deck.version + 1;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const pictureSrc =
    deck.thumbStamp === null
      ? null
      : thumbnailUrl(deck.id, deck.version, deck.thumbStamp);
  const showPicture = pictureSrc !== null && pictureSrc !== failedSrc;
  const dropping = canUpload && dropDeckId === deck.id;
  const dropData = canUpload
    ? {
        "data-drop-deck": deck.id,
        "data-drop-title": deck.title,
        "data-drop-next": nextVersion,
      }
    : {};

  return (
    <article
      {...dropData}
      aria-label={deck.title}
      className={`deck relative overflow-hidden rounded-lg bg-bg transition-[border-color,box-shadow,translate,scale] ${
        dropping ? DROP_SPOTLIGHT : "border border-bd hover:border-bd2"
      }`}
    >
      {dropping && (
        <div className="absolute inset-0 z-[3] grid place-items-center bg-[color-mix(in_srgb,var(--ac)_10%,transparent)]">
          <span className="rounded-md bg-ac px-2.5 py-1 text-[13px] font-medium text-white">
            Drop to add v{nextVersion}
          </span>
        </div>
      )}
      {canUpload && (
        <div className="deck-acts absolute top-2 right-2 z-[2] flex gap-1">
          {deck.access === "owner" && (
            <ShareButton
              deckId={deck.id}
              title={deck.title}
              className="ib size-[30px] shadow-pop"
            />
          )}
          <button
            type="button"
            className="ib size-[30px] shadow-pop"
            aria-label="Upload new version"
            data-tip="Upload a new version (or drop a file on the card)"
            onClick={() =>
              pick({ deckId: deck.id, title: deck.title, nextVersion })
            }
          >
            <Icon name="up" />
          </button>
          <DeckMenu deck={deck} />
        </div>
      )}
      {canSeeAnalytics(deck.access) && deck.newViews > 0 && (
        <Link
          href={`/decks/${deck.id}/analytics`}
          className="chip absolute top-2 left-2 z-[2] bg-ac text-white shadow-pop"
        >
          <span aria-hidden>●&nbsp;</span>
          {deck.newViews} new {deck.newViews === 1 ? "view" : "views"}
        </Link>
      )}
      <div className="relative box-content grid aspect-video place-items-center border-b border-bd bg-sf2 font-mono text-sm tracking-widest text-mu">
        {deck.openComments > 0 && (
          <span
            role="img"
            className="chip pointer-events-none absolute bottom-2 left-2 z-[2] gap-1 bg-white text-black shadow-pop"
            aria-label={`${deck.openComments} open ${deck.openComments === 1 ? "comment" : "comments"}`}
          >
            <Icon name="comment" size={13} />
            {deck.openComments}
          </span>
        )}
        {!showPicture ? (
          kind
        ) : (
          // biome-ignore lint/performance/noImgElement: authenticated dynamic route, next/image cannot optimise it
          <img
            src={pictureSrc}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-contain"
            onError={() => setFailedSrc(pictureSrc)}
          />
        )}
      </div>
      <div className="flex flex-col gap-1.5 px-3 py-2.5">
        <Link
          href={`/decks/${deck.id}`}
          className="truncate text-sm font-medium after:absolute after:inset-0 after:z-[1] after:content-['']"
        >
          {deck.title}
        </Link>
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate font-mono text-xs text-mu">
            {kind} ·{" "}
            {deck.access === "owner" ? (
              <LocalTime date={deck.updatedAt} />
            ) : (
              `from ${deck.ownerName ?? "someone removed"}`
            )}
          </span>
          <span className="flex gap-1">
            {deck.isPublic && (
              <span
                className="chip gap-1 border border-bd text-ok"
                data-tip="Anyone with the public link can view"
              >
                <Icon name="globe" size={13} />
                Public
              </span>
            )}
            {deck.shareCount > 0 && (
              <span
                className="chip gap-1 border border-bd text-mu"
                data-tip={`Shared with ${deck.shareCount} ${deck.shareCount === 1 ? "person" : "people"}`}
              >
                <Icon name="users" size={13} />
                {deck.shareCount}
              </span>
            )}
            <span
              className="chip chip-cur"
              data-tip="Current version. Links always show this one"
            >
              v{deck.version}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}

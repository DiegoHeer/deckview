"use client";

import { Icon } from "@/components/icon";

export type SlideInfo = { key: string; index?: number; count?: number };

const MAX_DOTS = 20;

export function ViewerFooter({
  slide,
  bounded,
  comments,
  onNav,
}: {
  slide: SlideInfo | null;
  // Only a PDF knows its ends: a site deck can still have steps on its last slide.
  bounded: boolean;
  comments: boolean;
  onNav: (dir: "next" | "prev") => void;
}) {
  const count = slide?.count;
  const index = slide?.index ?? 0;
  const atFirst = bounded && index === 0;
  const atLast = bounded && count !== undefined && index >= count - 1;

  return (
    <footer className="vfoot">
      <button
        type="button"
        className="ib"
        aria-label="Previous slide"
        data-tip="Previous slide"
        data-k="←"
        aria-disabled={atFirst}
        onClick={() => !atFirst && onNav("prev")}
      >
        <Icon name="l" />
      </button>
      {count !== undefined && count > 0 && (
        <>
          <span className="vcount" aria-live="polite">
            {index + 1} / {count}
          </span>
          {count <= MAX_DOTS && (
            <span className="vdots" data-tip="Where you are in the deck">
              {Array.from({ length: count }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: dots have no identity
                <i key={i} className={i === index ? "on" : undefined} />
              ))}
            </span>
          )}
        </>
      )}
      <button
        type="button"
        className="ib"
        aria-label="Next slide"
        data-tip="Next slide"
        data-k="→"
        aria-disabled={atLast}
        onClick={() => !atLast && onNav("next")}
      >
        <Icon name="r" />
      </button>
      {/* The buttons already name their keys; this is a visual reminder only. */}
      <span className="vkeys" aria-hidden="true">
        <kbd>←</kbd>
        <kbd>→</kbd>
        <span>move</span>
        <kbd>F</kbd>
        <span>full screen</span>
        <kbd>R</kbd>
        <span>remote</span>
        {comments && (
          <>
            <kbd>C</kbd>
            <span>comments</span>
          </>
        )}
      </span>
    </footer>
  );
}

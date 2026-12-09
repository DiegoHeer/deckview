"use client";

import { Icon } from "@/components/icon";
import type { NavDir } from "@/lib/nav-dir";
import { slideEnds } from "@/lib/slide-ends";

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
  onNav: (dir: NavDir) => void;
}) {
  const count = slide?.count;
  const index = slide?.index ?? 0;
  // First/Last also hide on a site deck that reports its index; the arrows only stop on a PDF.
  const ends = slideEnds(slide);
  const atFirst = bounded && ends.atFirst;
  const atLast = bounded && ends.atLast;

  return (
    <footer className="vfoot">
      <EndButton
        label="First slide"
        k="Home"
        icon="first"
        gone={ends.atFirst}
        onClick={() => onNav("start")}
      />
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
      <EndButton
        label="Last slide"
        k="End"
        icon="last"
        gone={ends.atLast}
        onClick={() => onNav("end")}
      />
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

// At its end the button fades out but keeps its place, so the others do not shift.
function EndButton({
  label,
  k,
  icon,
  gone,
  onClick,
}: {
  label: string;
  k: string;
  icon: "first" | "last";
  gone: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={gone ? "ib gone" : "ib"}
      aria-label={label}
      data-tip={label}
      data-k={k}
      aria-hidden={gone || undefined}
      tabIndex={gone ? -1 : undefined}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}

"use client";

import { Icon } from "@/components/icon";

export type SlideInfo = { key: string; index?: number; count?: number };

const MAX_DOTS = 20;

export function ViewerFooter({
  slide,
  onNav,
}: {
  slide: SlideInfo | null;
  onNav: (dir: "next" | "prev") => void;
}) {
  const count = slide?.count;
  const index = slide?.index ?? 0;
  const atFirst = count !== undefined && index === 0;
  const atLast = count !== undefined && index >= count - 1;

  return (
    <footer className="vfoot">
      <button
        type="button"
        className="ib"
        aria-label="Previous slide"
        data-tip="Previous slide"
        data-k="←"
        disabled={atFirst}
        onClick={() => onNav("prev")}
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
        disabled={atLast}
        onClick={() => onNav("next")}
      >
        <Icon name="r" />
      </button>
    </footer>
  );
}

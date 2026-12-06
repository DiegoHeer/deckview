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

  return (
    <footer className="vfoot">
      <button
        type="button"
        className="ib"
        aria-label="Previous slide"
        title="Previous slide (←)"
        onClick={() => onNav("prev")}
      >
        <Icon name="l" />
      </button>
      {count !== undefined && count > 0 && (
        <>
          <span className="vcount">
            {index + 1} / {count}
          </span>
          {count <= MAX_DOTS && (
            <span className="vdots" title="Where you are in the deck">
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
        title="Next slide (→)"
        onClick={() => onNav("next")}
      >
        <Icon name="r" />
      </button>
    </footer>
  );
}

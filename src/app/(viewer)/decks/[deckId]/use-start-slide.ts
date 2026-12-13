import { useEffect, useRef } from "react";
import type { SlideSpot } from "./use-comment-ui";
import type { SlideInfo } from "./viewer-footer";

/** The shown 1-based slide number, or null while the stage does not know it. */
export function slideNumber(slide: SlideInfo | null): number | null {
  return slide?.index === undefined ? null : slide.index + 1;
}

/**
 * Jumps once to `start` (1-based) when a version's stage first reports a slide.
 * A version with fewer slides opens on its last one.
 */
export function useStartSlide(
  start: number | null,
  slide: SlideInfo | null,
  goTo: (spot: SlideSpot) => void,
) {
  // Cleared while a new version loads (its slide is null), so each version jumps once.
  const jumped = useRef(false);
  useEffect(() => {
    if (slide === null) {
      jumped.current = false;
      return;
    }
    if (start === null || jumped.current) return;
    jumped.current = true;
    const index = Math.min(start, slide.count ?? start) - 1;
    if (index !== slide.index) {
      goTo({ slideKey: `slide-${index + 1}`, slideIndex: index });
    }
  }, [start, slide, goTo]);
}

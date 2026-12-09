import { slideEnds } from "@/lib/slide-ends";

export type SlideLabel = {
  number: string;
  total: string | null;
  progress: number | null;
};

// Some decks report only an index, some nothing: show what is known.
export function slideLabel(
  slide: { index?: number; count?: number } | null,
): SlideLabel | null {
  if (slide?.index === undefined) return null;
  const number = slide.index + 1;
  if (!slide.count) {
    return { number: `Slide ${number}`, total: null, progress: null };
  }
  return {
    number: String(number),
    total: `/ ${slide.count}`,
    progress: Math.min(1, number / slide.count),
  };
}

export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

// Holding at the end the deck is already on does nothing; an unknown place can always jump.
export function canJump(
  slide: { index?: number; count?: number } | null,
  dir: "prev" | "next",
): boolean {
  const ends = slideEnds(slide);
  return dir === "prev" ? !ends.atFirst : !ends.atLast;
}

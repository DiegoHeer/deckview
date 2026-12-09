import type { NavDir } from "@/lib/nav-dir";

export function pageIndex(index: number, count: number, dir: NavDir): number {
  const last = Math.max(0, count - 1);
  const target = {
    next: index + 1,
    prev: index - 1,
    start: 0,
    end: last,
  }[dir];
  return Math.max(0, Math.min(target, last));
}

// A deck that reports no index (plain HTML) has no known ends.
export function slideEnds(slide: { index?: number; count?: number } | null): {
  atFirst: boolean;
  atLast: boolean;
} {
  const index = slide?.index;
  if (index === undefined) return { atFirst: false, atLast: false };
  const count = slide?.count;
  return {
    atFirst: index === 0,
    atLast: count !== undefined && index >= count - 1,
  };
}

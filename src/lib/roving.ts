const STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

// The item a key moves to in a tab list or menu, wrapping at the ends; null for
// any other key. current is -1 when no item has focus yet.
export function nextIndex(
  current: number,
  count: number,
  key: string,
): number | null {
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const step = STEP[key];
  if (step === undefined) return null;
  if (current < 0) return step > 0 ? 0 : count - 1;
  return (current + step + count) % count;
}

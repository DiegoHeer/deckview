import type { ThreadView } from "@/db/comments";

export type SlideGroup = {
  slideKey: string;
  slideIndex: number | null;
  threads: ThreadView[];
};

export function visibleThreads(
  threads: ThreadView[],
  showResolved: boolean,
): ThreadView[] {
  return showResolved ? threads : threads.filter((t) => !t.resolved);
}

export function threadsOnSlide(
  threads: ThreadView[],
  slideKey: string | null,
  showResolved: boolean,
): ThreadView[] {
  if (slideKey === null) return [];
  return visibleThreads(threads, showResolved).filter(
    (t) => t.slideKey === slideKey,
  );
}

export function openCount(threads: ThreadView[]): number {
  return threads.filter((t) => !t.resolved).length;
}

function bySlideOrder(a: SlideGroup, b: SlideGroup): number {
  if (a.slideIndex !== b.slideIndex) {
    if (a.slideIndex === null) return 1;
    if (b.slideIndex === null) return -1;
    return a.slideIndex - b.slideIndex;
  }
  return a.slideKey.localeCompare(b.slideKey);
}

export function groupBySlide(threads: ThreadView[]): SlideGroup[] {
  const groups = new Map<string, SlideGroup>();
  for (const thread of threads) {
    const group = groups.get(thread.slideKey) ?? {
      slideKey: thread.slideKey,
      slideIndex: thread.slideIndex,
      threads: [],
    };
    group.threads.push(thread);
    groups.set(thread.slideKey, group);
  }
  return [...groups.values()].sort(bySlideOrder);
}

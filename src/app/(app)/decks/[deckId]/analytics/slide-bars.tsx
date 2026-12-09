"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import {
  formatDuration,
  formatSlideTime,
  listSlides,
  type SlideTotal,
} from "@/lib/analytics-format";
import { loadSlideTimes, type SlideTimesView } from "./actions";
import { CommentMark } from "./comment-mark";

export type Picture = (version: number, index: number) => ReactNode;

// Time per slide for one person or one visit, one version at a time.
export function SlideBars({
  deckId,
  scope,
  picture,
}: {
  deckId: string;
  scope: { person?: string; visitId?: string };
  picture?: Picture;
}) {
  const [view, setView] = useState<SlideTimesView | null>(null);
  const [version, setVersion] = useState<number | undefined>();
  const { person, visitId } = scope;

  useEffect(() => {
    let live = true;
    loadSlideTimes(deckId, { person, visitId }, version).then((next) => {
      if (live) setView(next);
    });
    return () => {
      live = false;
    };
  }, [deckId, person, visitId, version]);

  if (!view) return <p className="text-[13px] text-mu">Loading…</p>;
  if (view.versions.length === 0) {
    return <p className="text-[13px] text-mu">No slide data for this visit.</p>;
  }
  return (
    <div className="flex flex-col gap-2 border-l-2 border-ac pl-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs uppercase tracking-wider text-mu">
          Time per slide
        </span>
        <label className="flex items-center gap-1.5 text-[13px] text-mu">
          Version
          <select
            className="rounded-md border border-bd bg-bg px-1.5 py-0.5 font-mono text-[13px] text-ink"
            value={view.version}
            onChange={(e) => setVersion(Number(e.target.value))}
          >
            {view.versions.map((v) => (
              <option key={v.number} value={v.number}>
                v{v.number} · {v.visits} {v.visits === 1 ? "visit" : "visits"}
                {v.current ? " · current" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Bars deckId={deckId} view={view} picture={picture} />
    </div>
  );
}

function Bars({
  deckId,
  view,
  picture,
}: {
  deckId: string;
  view: SlideTimesView;
  picture?: Picture;
}) {
  if (view.slides.every((s) => s.key === "")) {
    const total = view.slides.reduce((sum, s) => sum + s.ms, 0);
    return (
      <p className="text-[13px] text-mu">
        This deck does not report its slides. Time on the deck:{" "}
        <span className="font-mono text-ink">{formatDuration(total)}</span>
      </p>
    );
  }
  const slides = listSlides(view.slides, view.count);
  const most = Math.max(1, ...slides.map((s) => s.ms));
  return (
    <ol className="flex flex-col gap-1.5">
      {slides.map((s) => (
        <li
          key={s.key}
          className="grid grid-cols-[90px_1fr_44px_auto] items-center gap-2 text-xs"
        >
          <span className="truncate text-mu">
            {(s.index !== null && picture?.(view.version, s.index)) ||
              slideName(s)}
          </span>
          <span className="h-2.5 overflow-hidden rounded-full bg-sf2">
            <span
              className="block h-full rounded-full bg-ac"
              style={{ width: `${(s.ms / most) * 100}%` }}
            />
          </span>
          <span className="text-right font-mono">{formatSlideTime(s.ms)}</span>
          <SlideComments deckId={deckId} version={view.version} slide={s} />
        </li>
      ))}
    </ol>
  );
}

function slideName(slide: SlideTotal): string {
  return slide.index !== null ? `Slide ${slide.index + 1}` : slide.key;
}

function SlideComments({
  deckId,
  version,
  slide,
}: {
  deckId: string;
  version: number;
  slide: SlideTotal;
}) {
  if (!slide.comments || !slide.threadId) return <span />;
  return (
    <Link
      href={`/decks/${deckId}?v=${version}&comment=${slide.threadId}`}
      className="hover:underline"
    >
      <CommentMark count={slide.comments} />
    </Link>
  );
}

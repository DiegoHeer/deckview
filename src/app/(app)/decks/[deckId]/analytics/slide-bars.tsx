"use client";

import { type ReactNode, useEffect, useState } from "react";
import { formatDuration, formatSlideTime } from "@/lib/analytics-format";
import { loadSlideTimes, type SlideTimesView } from "./actions";

type Slide = SlideTimesView["slides"][number];

// Time per slide for one person or one visit, one version at a time.
export function SlideBars({
  deckId,
  scope,
  picture,
}: {
  deckId: string;
  scope: { person?: string; visitId?: string };
  picture?: (version: number, index: number) => ReactNode;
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
      <Bars view={view} picture={picture} />
    </div>
  );
}

function Bars({
  view,
  picture,
}: {
  view: SlideTimesView;
  picture?: (version: number, index: number) => ReactNode;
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
  const slides = withUnseen(view.slides, view.count);
  const most = Math.max(1, ...slides.map((s) => s.ms));
  return (
    <ol className="flex flex-col gap-1.5">
      {slides
        .filter((s) => s.key !== "")
        .map((s) => (
          <li
            key={s.key}
            className="grid grid-cols-[90px_1fr_44px] items-center gap-2 text-xs"
          >
            <span className="truncate text-mu">
              {s.index !== null && picture
                ? picture(view.version, s.index)
                : slideName(s)}
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-sf2">
              <span
                className="block h-full rounded-full bg-ac"
                style={{ width: `${(s.ms / most) * 100}%` }}
              />
            </span>
            <span className="text-right font-mono">
              {formatSlideTime(s.ms)}
            </span>
          </li>
        ))}
    </ol>
  );
}

function slideName(slide: Slide): string {
  return slide.index !== null ? `Slide ${slide.index + 1}` : slide.key;
}

// Numbered decks list every slide, so never-seen slides show as "—".
function withUnseen(slides: Slide[], count: number | null): Slide[] {
  if (count === null || slides.some((s) => s.key !== "" && s.index === null)) {
    return slides;
  }
  const byIndex = new Map(slides.map((s) => [s.index, s]));
  const all = Array.from(
    { length: count },
    (_, index) => byIndex.get(index) ?? { key: `#${index}`, index, ms: 0 },
  );
  return [
    ...all,
    ...slides.filter((s) => s.index === null || s.index >= count),
  ];
}

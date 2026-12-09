"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import type { TouchAction } from "@/lib/pdf-nav";
import { StageCover } from "./pdf-stage";
import { useReportReady } from "./use-report-ready";
import { useStageTouch } from "./use-stage-touch";

export function ImageStage({
  slides,
  title,
  index,
  onLoad,
  onTouch,
  overlay,
  onReady,
}: {
  slides: string[];
  title: string;
  index: number;
  onLoad: (count: number) => void;
  onTouch: (action: TouchAction) => void;
  overlay?: ReactNode;
  onReady?: (ready: boolean) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const touch = useStageTouch(stage, onTouch);
  // The slide whose picture is on screen; a new one loads behind it.
  const [drawn, setDrawn] = useState<number | null>(null);
  const [broken, setBroken] = useState<number | null>(null);
  const [ratio, setRatio] = useState<string | null>(null);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  const count = slides.length;
  const ready = drawn === index && broken !== index;
  useReportReady(ready, onReady);

  useEffect(() => onLoadRef.current(count), [count]);
  usePreloadNeighbours(slides, index);

  const shown = (img: HTMLImageElement) => {
    setRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
    setDrawn(index);
    setBroken(null);
  };

  return (
    <div
      ref={stage}
      className="stage pdf"
      style={ratio ? ({ "--ratio": ratio } as CSSProperties) : undefined}
      data-slide-key={String(index)}
      data-drawn={drawn ?? undefined}
      {...touch}
    >
      {/* biome-ignore lint/performance/noImgElement: deck files come from /d/, not next/image */}
      <img
        src={slides[index]}
        alt={`${title}, slide ${index + 1} of ${count}`}
        onLoad={(e) => shown(e.currentTarget)}
        onError={() => setBroken(index)}
      />
      <StageCover
        failed={false}
        slideBroken={broken === index}
        loading={drawn === null}
      />
      {ready && overlay}
    </div>
  );
}

// The next and the previous picture are fetched early, so a key press shows them at once.
function usePreloadNeighbours(slides: string[], index: number) {
  useEffect(() => {
    for (const src of [slides[index + 1], slides[index - 1]]) {
      if (src) new Image().src = src;
    }
  }, [slides, index]);
}

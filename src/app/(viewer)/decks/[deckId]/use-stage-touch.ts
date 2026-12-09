"use client";

import { type RefObject, type TouchEvent, useRef } from "react";
import { type Point, type TouchAction, touchAction } from "@/lib/pdf-nav";
import { isPinTouch } from "./pin-layer";

export function useStageTouch(
  stage: RefObject<HTMLElement | null>,
  onTouch: (action: TouchAction) => void,
): {
  onTouchStart: (e: TouchEvent) => void;
  onTouchEnd: (e: TouchEvent) => void;
} {
  const start = useRef<Point | null>(null);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches.length === 1 ? e.touches[0] : null;
    start.current =
      t && !isPinTouch(e.target) ? relative(stage.current, t) : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = start.current;
    start.current = null;
    if (!from || e.changedTouches.length !== 1 || !stage.current) return;
    const to = relative(stage.current, e.changedTouches[0]);
    const action = touchAction(from, to, stage.current.clientWidth);
    if (!action) return;
    e.preventDefault();
    onTouch(action);
  };

  return { onTouchStart, onTouchEnd };
}

function relative(
  el: HTMLElement | null,
  t: { clientX: number; clientY: number },
): Point {
  const box = el?.getBoundingClientRect();
  return { x: t.clientX - (box?.left ?? 0), y: t.clientY - (box?.top ?? 0) };
}

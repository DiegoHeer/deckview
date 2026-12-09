"use client";

import {
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { holdEnd, holdProgress } from "./hold";

const FLASH_MS = 400;

export function useHold(opts: {
  enabled: boolean;
  onTap: () => void;
  onJump: () => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const latest = useRef(opts);
  const frame = useRef(0);
  const startedAt = useRef(0);
  const pressed = useRef(false);
  const jumped = useRef(false);

  useEffect(() => {
    latest.current = opts;
  });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  const tick = useCallback(() => {
    const value = holdProgress(performance.now() - startedAt.current);
    if (value === 1) {
      jumped.current = true;
      setProgress(null);
      setFlash(true);
      navigator.vibrate?.(30);
      latest.current.onJump();
      return;
    }
    setProgress(value);
    frame.current = requestAnimationFrame(tick);
  }, []);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      // Keeps the release on the button when the finger slides off it.
      e.currentTarget.setPointerCapture(e.pointerId);
      pressed.current = true;
      jumped.current = false;
      startedAt.current = performance.now();
      if (latest.current.enabled) frame.current = requestAnimationFrame(tick);
    },
    [tick],
  );

  const release = useCallback((event: "up" | "cancel") => {
    if (!pressed.current) return;
    pressed.current = false;
    cancelAnimationFrame(frame.current);
    setProgress(null);
    if (holdEnd(event, jumped.current) === "tap") latest.current.onTap();
  }, []);

  return {
    progress,
    flash,
    handlers: {
      onPointerDown,
      onPointerUp: useCallback(() => release("up"), [release]),
      onPointerCancel: useCallback(() => release("cancel"), [release]),
      // A long press must not open the browser's menu.
      onContextMenu: useCallback((e: MouseEvent) => e.preventDefault(), []),
    },
  };
}

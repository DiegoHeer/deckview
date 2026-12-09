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
  // True from the jump until the finger lifts.
  const [jumped, setJumped] = useState(false);
  const latest = useRef(opts);
  const frame = useRef(0);
  const startedAt = useRef(0);
  // The one pointer this press follows; a second finger is ignored.
  const pointer = useRef<number | null>(null);
  const didJump = useRef(false);
  // Set when a pointer already acted, so its click does not step again.
  const pointerActed = useRef(false);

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
      didJump.current = true;
      setProgress(null);
      setJumped(true);
      setFlash(true);
      latest.current.onJump();
      // After onJump: its own short tap buzz would cut this one off.
      navigator.vibrate?.(30);
      return;
    }
    setProgress(value);
    frame.current = requestAnimationFrame(tick);
  }, []);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || pointer.current !== null) return;
      // Keeps the release on the button when the finger slides off it.
      e.currentTarget.setPointerCapture(e.pointerId);
      pointer.current = e.pointerId;
      didJump.current = false;
      pointerActed.current = false;
      startedAt.current = performance.now();
      if (latest.current.enabled) frame.current = requestAnimationFrame(tick);
    },
    [tick],
  );

  const release = useCallback(
    (e: PointerEvent<HTMLElement>, event: "up" | "cancel") => {
      if (e.pointerId !== pointer.current) return;
      pointer.current = null;
      cancelAnimationFrame(frame.current);
      setProgress(null);
      setJumped(false);
      if (event === "up") pointerActed.current = true;
      if (holdEnd(event, didJump.current) === "tap") latest.current.onTap();
    },
    [],
  );

  return {
    progress,
    flash,
    jumped,
    handlers: {
      onPointerDown,
      onPointerUp: useCallback(
        (e: PointerEvent<HTMLElement>) => release(e, "up"),
        [release],
      ),
      onPointerCancel: useCallback(
        (e: PointerEvent<HTMLElement>) => release(e, "cancel"),
        [release],
      ),
      // Keyboard (detail 0) and screen reader clicks come without a pointer press.
      onClick: useCallback((e: MouseEvent) => {
        if (e.detail !== 0 && pointerActed.current) {
          pointerActed.current = false;
          return;
        }
        latest.current.onTap();
      }, []),
      // A long press must not open the browser's menu.
      onContextMenu: useCallback((e: MouseEvent) => e.preventDefault(), []),
    },
  };
}

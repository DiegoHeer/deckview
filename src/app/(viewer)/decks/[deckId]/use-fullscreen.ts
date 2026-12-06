"use client";

import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const IDLE_MS = 1500;

// Full screen on the viewer root (not the iframe), so it survives slide and
// version changes. Where the Fullscreen API is missing (iPhone) the .fs class
// alone fills the window. While on, controls hide after 1.5 s without movement.
export function useFullscreen(root: RefObject<HTMLElement | null>) {
  const [on, setOn] = useState(false);
  const [idle, setIdle] = useState(false);
  const onRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(timer.current);
    if (onRef.current) timer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }, []);

  const exit = useCallback(() => {
    onRef.current = false;
    setOn(false);
    setIdle(false);
    clearTimeout(timer.current);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  const enter = useCallback(() => {
    onRef.current = true;
    setOn(true);
    wake();
    root.current?.requestFullscreen?.().catch(() => {});
  }, [root, wake]);

  const toggle = useCallback(
    () => (onRef.current ? exit() : enter()),
    [enter, exit],
  );

  const toggleIdle = useCallback(() => {
    if (!onRef.current) return;
    clearTimeout(timer.current);
    setIdle((was) => !was);
  }, []);

  useEffect(() => {
    const left = () => {
      if (!document.fullscreenElement && onRef.current) exit();
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerType === "mouse") wake();
    };
    document.addEventListener("fullscreenchange", left);
    document.addEventListener("pointermove", moved);
    return () => {
      document.removeEventListener("fullscreenchange", left);
      document.removeEventListener("pointermove", moved);
      clearTimeout(timer.current);
    };
  }, [exit, wake]);

  return { on, idle, toggle, exit, wake, toggleIdle };
}

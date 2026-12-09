"use client";

import { useEffect } from "react";

// Keeps the phone awake during a talk. The browser drops the lock when the
// page is hidden, so take it again when the page comes back.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const take = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (done) next.release();
        else lock = next;
      } catch {
        // Denied (battery saver, no user gesture yet): the remote still works.
      }
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", take);
      lock?.release();
    };
  }, [active]);
}

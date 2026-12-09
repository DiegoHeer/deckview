import { useEffect } from "react";

// Tells the viewer whether the slide is on screen, i.e. whether the stage draws its overlay.
export function useReportReady(
  ready: boolean,
  onReady?: (ready: boolean) => void,
) {
  useEffect(() => {
    onReady?.(ready);
    return () => onReady?.(false);
  }, [ready, onReady]);
}

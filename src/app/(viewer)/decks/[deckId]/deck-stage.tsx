"use client";

import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { DECK_SANDBOX } from "@/lib/deck-serve/sandbox";
import { useReportReady } from "./use-report-ready";

export function DeckStage({
  src,
  title,
  frameRef,
  slideKey,
  overlay,
  onReady,
}: {
  src: string;
  title: string;
  frameRef: RefObject<HTMLIFrameElement | null>;
  slideKey: string | null;
  overlay?: ReactNode;
  onReady?: (ready: boolean) => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const ready = loaded;
  useReportReady(ready, onReady);
  useEffect(() => setHydrated(true), []);

  return (
    <div className="stage" data-slide-key={slideKey ?? undefined}>
      <iframe
        ref={frameRef}
        // Set after hydration: a load that ends before React listens is lost,
        // and the cover would stay.
        src={hydrated ? src : undefined}
        title={title}
        sandbox={DECK_SANDBOX}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
      />
      {!loaded && (
        <div className="loadscr">
          <div>
            <Logo size={44} loading />
            Opening deck…
          </div>
        </div>
      )}
      {ready && overlay}
    </div>
  );
}

"use client";

import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { DECK_SANDBOX } from "@/lib/deck-serve/sandbox";

export function DeckStage({
  src,
  title,
  frameRef,
  slideKey,
  overlay,
}: {
  src: string;
  title: string;
  frameRef: RefObject<HTMLIFrameElement | null>;
  slideKey: string | null;
  overlay?: ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  const [hydrated, setHydrated] = useState(false);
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
      {loaded && overlay}
    </div>
  );
}

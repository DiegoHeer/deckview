"use client";

import { type RefObject, useState } from "react";
import { Logo } from "@/components/logo";

export function DeckStage({
  src,
  title,
  frameRef,
  slideKey,
}: {
  src: string;
  title: string;
  frameRef: RefObject<HTMLIFrameElement | null>;
  slideKey: string | null;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="stage" data-slide-key={slideKey ?? undefined}>
      <iframe
        ref={frameRef}
        src={src}
        title={title}
        sandbox="allow-scripts allow-popups allow-forms"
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
    </div>
  );
}

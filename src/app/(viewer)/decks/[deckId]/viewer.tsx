"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { usePopupMenu } from "@/components/use-popup-menu";
import {
  type DeckMessage,
  isDeckMessage,
  type ParentMessage,
} from "@/lib/deck-serve/protocol";
import { DECK_LINK_REFRESH_MS } from "@/lib/deck-token-ttl";
import type { ViewerKeyAction } from "@/lib/viewer-keys";
import { deckSubtitle } from "@/lib/viewer-messages";
import { DeckStage } from "./deck-stage";
import type { ViewerData } from "./load";
import { OldVersionBanner } from "./old-version-banner";
import { useFullscreen } from "./use-fullscreen";
import { useViewerKeys } from "./use-viewer-keys";
import { VersionMenu } from "./version-menu";
import { type SlideInfo, ViewerFooter } from "./viewer-footer";

export function Viewer({ data }: { data: ViewerData }) {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const router = useRouter();
  const menu = usePopupMenu();
  const fs = useFullscreen(root);
  const [slide, setSlide] = useState<SlideInfo | null>(null);
  const download = `/api/decks/${data.deckId}/versions/${data.shown}/download`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new version starts unknown
  useEffect(() => setSlide(null), [data.shown]);

  // Deck links expire after 12 h; fetch fresh ones before that for an open tab.
  useEffect(() => {
    const timer = setTimeout(() => router.refresh(), DECK_LINK_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [router]);

  // A click in the deck moves focus into the iframe, which the menu's own
  // outside-click check cannot see.
  const { open: menuOpen, setOpen: setMenuOpen } = menu;
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener("blur", close);
    return () => window.removeEventListener("blur", close);
  }, [menuOpen, setMenuOpen]);

  const nav = useCallback((dir: "next" | "prev") => {
    const message: ParentMessage = { type: "dv:nav", dir };
    frame.current?.contentWindow?.postMessage(message, "*");
  }, []);

  const onKey = useCallback(
    (action: ViewerKeyAction) => {
      if (action === "next" || action === "prev") nav(action);
      else if (action === "fullscreen") fs.toggle();
      else if (menuOpen) setMenuOpen(false);
      else fs.exit();
    },
    [nav, fs.toggle, fs.exit, menuOpen, setMenuOpen],
  );
  useViewerKeys(onKey);

  useEffect(() => {
    const handle = (m: DeckMessage) => {
      if (m.type === "dv:slide") setSlide(m);
      else if (m.type === "dv:key")
        onKey(m.key === "f" ? "fullscreen" : "escape");
      else if (m.type === "dv:move") fs.wake();
      else fs.toggleIdle();
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (isDeckMessage(e.data)) handle(e.data);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onKey, fs.wake, fs.toggleIdle]);

  const classes = ["vroot", fs.on && "fs", fs.on && fs.idle && "idle"];

  return (
    <div ref={root} className={classes.filter(Boolean).join(" ")}>
      <header className="vbar">
        <Link
          href="/"
          className="ib"
          aria-label="Back to workspace"
          title="Back to your workspace"
        >
          <Icon name="back" />
        </Link>
        <span className="vtitle">
          <b>{data.title}</b>
          <small>{deckSubtitle(data.kind, data.access, data.ownerName)}</small>
        </span>
        <VersionMenu data={data} menu={menu} />
        <a
          href={download}
          className="ib hide-sm"
          aria-label="Download"
          title="Download this version"
        >
          <Icon name="dl" />
        </a>
        <button
          type="button"
          className="ib"
          aria-label="Full screen"
          aria-pressed={fs.on}
          title="Full screen. Controls hide when you stop moving (F)"
          onClick={fs.toggle}
        >
          <Icon name="full" />
        </button>
      </header>
      <OldVersionBanner data={data} />
      <div className="stagewrap">
        {data.src ? (
          <DeckStage
            key={data.shown}
            src={data.src}
            title={data.title}
            frameRef={frame}
            slideKey={slide?.key ?? null}
          />
        ) : (
          <div className="stage">
            <PptxNote download={download} />
          </div>
        )}
      </div>
      {data.src && <ViewerFooter slide={slide} onNav={nav} />}
    </div>
  );
}

function PptxNote({ download }: { download: string }) {
  return (
    <div className="stage-note">
      <p>
        PowerPoint slides come in a later update. Download the file to view it.
      </p>
      <a href={download} className="btn btn-primary">
        Download
      </a>
    </div>
  );
}

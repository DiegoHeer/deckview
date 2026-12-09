"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { ShareButton } from "@/components/share/share-button";
import { usePopupMenu } from "@/components/use-popup-menu";
import {
  type DeckMessage,
  isDeckMessage,
  type ParentMessage,
} from "@/lib/deck-serve/protocol";
import { DECK_LINK_REFRESH_MS } from "@/lib/deck-token-ttl";
import type { TouchAction } from "@/lib/pdf-nav";
import type { ViewerKeyAction } from "@/lib/viewer-keys";
import { deckSubtitle } from "@/lib/viewer-messages";
import { DeckStage } from "./deck-stage";
import type { ViewerData } from "./load";
import { OldVersionBanner } from "./old-version-banner";
import { PdfStage } from "./pdf-stage";
import { RemoteControl } from "./remote-control";
import { useFullscreen } from "./use-fullscreen";
import { useRemote } from "./use-remote";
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
  const [page, setPage] = useState({ index: 0, count: 0 });
  const { download, versions, publicBy } = data.links;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new version starts unknown
  useEffect(() => {
    setSlide(null);
    setPage({ index: 0, count: 0 });
  }, [data.shown]);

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

  const { stage } = data;
  const isPdf = stage.show === "pdf" && stage.src !== null;
  const nav = useCallback(
    (dir: "next" | "prev") => {
      if (isPdf) {
        setPage((p) => ({ ...p, index: step(p.index, p.count, dir) }));
        return;
      }
      const message: ParentMessage = { type: "dv:nav", dir };
      frame.current?.contentWindow?.postMessage(message, "*");
    },
    [isPdf],
  );
  const onPdfLoad = useCallback(
    (count: number) => setPage((p) => ({ ...p, count })),
    [],
  );
  const onPdfTouch = useCallback(
    (action: TouchAction) => (action === "tap" ? fs.toggleIdle() : nav(action)),
    [fs.toggleIdle, nav],
  );

  const shownSlide = useMemo<SlideInfo | null>(() => {
    if (!isPdf) return slide;
    return page.count > 0 ? { key: String(page.index), ...page } : null;
  }, [isPdf, slide, page]);
  const remote = useRemote({
    createUrl: data.links.remote,
    deckId: data.deckId,
    version: data.shown,
    slide: shownSlide,
    notes: null,
    onNav: nav,
  });

  const onKey = useCallback(
    (action: ViewerKeyAction) => {
      if (action === "next" || action === "prev") nav(action);
      else if (action === "fullscreen") fs.toggle();
      else if (action === "remote") {
        if (stage.src && remote.status === "off") remote.start();
      } else if (menuOpen) setMenuOpen(false);
      else fs.exit();
    },
    [
      nav,
      fs.toggle,
      fs.exit,
      menuOpen,
      setMenuOpen,
      stage.src,
      remote.status,
      remote.start,
    ],
  );
  useViewerKeys(onKey);

  useEffect(() => {
    const handle = (m: DeckMessage) => {
      if (m.type === "dv:slide") setSlide(m);
      else if (m.type === "dv:key") onKey(DECK_KEYS[m.key]);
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
        {publicBy === null ? (
          <Link
            href="/"
            className="ib"
            aria-label="Back to workspace"
            data-tip="Back to your workspace"
          >
            <Icon name="back" />
          </Link>
        ) : (
          <Logo size={22} />
        )}
        <span className="vtitle">
          <b>{data.title}</b>
          <small>
            {publicBy === null
              ? deckSubtitle(data.kind, data.access, data.ownerName)
              : `Shared by ${publicBy}`}
          </small>
        </span>
        {versions && <VersionMenu data={data} menu={menu} />}
        {download && (
          <a
            href={download}
            className="ib hide-sm"
            aria-label="Download"
            data-tip="Download this version"
          >
            <Icon name="dl" />
          </a>
        )}
        {data.access === "owner" && (
          <ShareButton deckId={data.deckId} title={data.title} className="ib" />
        )}
        {/* Kept while paired, so a version without slides can still end it. */}
        {(stage.src || remote.status !== "off") && (
          <RemoteControl remote={remote} />
        )}
        <button
          type="button"
          className="ib"
          aria-label="Full screen"
          aria-pressed={fs.on}
          data-tip="Full screen. Controls hide when you stop moving"
          data-k="F"
          onClick={fs.toggle}
        >
          <Icon name="full" />
        </button>
      </header>
      <OldVersionBanner data={data} />
      <main className="stagewrap">
        {stage.src && stage.show === "site" ? (
          <DeckStage
            key={data.shown}
            src={stage.src}
            title={data.title}
            frameRef={frame}
            slideKey={slide?.key ?? null}
          />
        ) : stage.src ? (
          <PdfStage
            key={data.shown}
            src={stage.src}
            title={data.title}
            index={page.index}
            onLoad={onPdfLoad}
            onTouch={onPdfTouch}
          />
        ) : (
          <div className="stage">
            <PptxNote download={download} />
          </div>
        )}
      </main>
      {stage.src && (
        <ViewerFooter slide={shownSlide} bounded={isPdf} onNav={nav} />
      )}
    </div>
  );
}

const DECK_KEYS = {
  f: "fullscreen",
  r: "remote",
  Escape: "escape",
} as const satisfies Record<string, ViewerKeyAction>;

function PptxNote({ download }: { download: string | null }) {
  return (
    <div className="stage-note">
      <p>
        This version was uploaded before slides were supported. Upload it again
        to see the slides.
      </p>
      {download && (
        <a href={download} className="btn btn-primary">
          Download
        </a>
      )}
    </div>
  );
}

function step(index: number, count: number, dir: "next" | "prev"): number {
  const next = dir === "next" ? index + 1 : index - 1;
  return Math.max(0, Math.min(next, count - 1));
}

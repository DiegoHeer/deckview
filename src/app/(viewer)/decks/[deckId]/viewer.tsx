"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { ShareButton } from "@/components/share/share-button";
import { usePopupMenu } from "@/components/use-popup-menu";
import { openCount } from "@/lib/comments/view-state";
import {
  type DeckMessage,
  isDeckMessage,
  type ParentMessage,
} from "@/lib/deck-serve/protocol";
import { DECK_LINK_REFRESH_MS } from "@/lib/deck-token-ttl";
import { isNavDir, type NavDir } from "@/lib/nav-dir";
import type { TouchAction } from "@/lib/pdf-nav";
import { pageIndex } from "@/lib/slide-ends";
import { versionHref } from "@/lib/slide-param";
import type { ViewerKeyAction } from "@/lib/viewer-keys";
import { deckSubtitle } from "@/lib/viewer-messages";
import { CommentPopover } from "./comment-popover";
import { CommentsButton } from "./comments-button";
import { CommentsPanel } from "./comments-panel";
import { DeckStage } from "./deck-stage";
import { ImageStage } from "./image-stage";
import type { ViewerData } from "./load";
import { OldVersionBanner } from "./old-version-banner";
import { PdfStage } from "./pdf-stage";
import { PinLayer } from "./pin-layer";
import { RemoteControl } from "./remote-control";
import { type SlideSpot, useCommentUi } from "./use-comment-ui";
import { useComments } from "./use-comments";
import { useFullscreen } from "./use-fullscreen";
import { useRemote } from "./use-remote";
import { useRunChange } from "./use-run-change";
import { useSlideTracking } from "./use-slide-tracking";
import { slideNumber, useStartSlide } from "./use-start-slide";
import { useViewerKeys } from "./use-viewer-keys";
import { VersionMenu } from "./version-menu";
import { type SlideInfo, ViewerFooter } from "./viewer-footer";

// track: the public link name; set only on /s/<name>, where visits count.
// startSlide: the 1-based slide to open on (?slide=), kept across version switches.
export function Viewer({
  data,
  track,
  startSlide = null,
}: {
  data: ViewerData;
  track?: string;
  startSlide?: number | null;
}) {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const stageWrap = useRef<HTMLElement>(null);
  const router = useRouter();
  const menu = usePopupMenu();
  const fs = useFullscreen(root);
  // The last dv:slide from a site deck, with its reveal.js notes if any.
  const [slide, setSlide] = useState<(SlideInfo & { notes?: string }) | null>(
    null,
  );
  const [page, setPage] = useState({ index: 0, count: 0 });
  const [stageReady, setStageReady] = useState(false);
  const { download, versions, publicBy } = data.links;

  // A new version starts unknown. Reset while rendering, not in an effect: a stage
  // that knows its count at once (pictures) reports it in its own effect, which runs first.
  const [shownVersion, setShownVersion] = useState(data.shown);
  if (shownVersion !== data.shown) {
    setShownVersion(data.shown);
    setSlide(null);
    setPage({ index: 0, count: 0 });
  }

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
  // Slides the viewer pages itself (pdf, pictures), not a site in the iframe.
  const paged = stage.show !== "site" && stage.src !== null;
  const nav = useCallback(
    (dir: NavDir) => {
      if (paged) {
        setPage((p) => ({ ...p, index: pageIndex(p.index, p.count, dir) }));
        return;
      }
      const message: ParentMessage = { type: "dv:nav", dir };
      frame.current?.contentWindow?.postMessage(message, "*");
    },
    [paged],
  );
  const onPagedLoad = useCallback(
    (count: number) => setPage((p) => ({ ...p, count })),
    [],
  );
  const onPagedTouch = useCallback(
    (action: TouchAction) => (action === "tap" ? fs.toggleIdle() : nav(action)),
    [fs.toggleIdle, nav],
  );
  const goTo = useCallback(
    ({ slideKey, slideIndex }: SlideSpot) => {
      if (!paged) {
        const message: ParentMessage = {
          type: "dv:goto",
          key: slideKey,
          ...(slideIndex !== null && { index: slideIndex }),
        };
        frame.current?.contentWindow?.postMessage(message, "*");
      } else if (slideIndex !== null) {
        setPage((p) => ({
          ...p,
          index: Math.max(0, Math.min(slideIndex, p.count - 1)),
        }));
      }
    },
    [paged],
  );

  const shownSlide = useMemo<SlideInfo | null>(() => {
    if (!paged) return slide;
    return page.count > 0 ? { key: String(page.index), ...page } : null;
  }, [paged, slide, page]);
  useStartSlide(startSlide, shownSlide, goTo);
  const comments = useComments({
    access: data.comments,
    deckId: data.deckId,
    version: data.shown,
    openComment: data.openComment,
  });
  const run = useRunChange(comments);
  const ui = useCommentUi({
    comments,
    slide: shownSlide,
    fullscreen: fs.on,
    stageReady,
    openComment: data.openComment,
    goTo,
  });
  const remote = useRemote({
    createUrl: data.links.remote,
    deckId: data.deckId,
    version: data.shown,
    slide: shownSlide,
    notes: paged ? null : (slide?.notes ?? null),
    onNav: nav,
  });

  const onKey = useCallback(
    (action: ViewerKeyAction) => {
      if (isNavDir(action)) nav(action);
      else if (action === "fullscreen") fs.toggle();
      else if (action === "remote") {
        if (stage.src && remote.status === "off") remote.start();
      } else if (action === "comments") ui.toggleKey();
      else if (menuOpen) setMenuOpen(false);
      else if (!ui.escapeKey()) fs.exit();
    },
    [
      nav,
      ui.toggleKey,
      ui.escapeKey,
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

  const overlay = ui.showing && (
    <PinLayer
      threads={ui.pins}
      active={comments.active}
      placing={ui.placing}
      draft={ui.draft}
      colour={comments.colour}
      onPick={ui.pick}
      onPlace={ui.place}
    />
  );
  const popover = ui.showing && ui.draft && (
    <CommentPopover
      draft={ui.draft}
      wrap={stageWrap}
      version={data.shown}
      guestEmail={comments.guestEmail}
      colour={comments.colour}
      run={run}
      onDraftChange={ui.typeDraft}
      onPosted={ui.cancel}
      onCancel={ui.cancel}
    />
  );
  const panel = (
    <CommentsPanel
      comments={comments}
      slide={shownSlide}
      paged={paged}
      placing={ui.placing}
      onClose={ui.close}
      onSelect={ui.select}
      onOlderVersion={(v) =>
        router.push(
          versionHref(
            data.links.home,
            v,
            data.current,
            slideNumber(shownSlide),
          ),
        )
      }
    />
  );
  const classes = ["vroot", fs.on && "fs", fs.on && fs.idle && "idle"];
  useSlideTracking(track, data.shown, shownSlide);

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
        {versions && (
          <VersionMenu
            data={data}
            menu={menu}
            slide={slideNumber(shownSlide)}
          />
        )}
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
        {comments.enabled && !fs.on && (
          <CommentsButton
            open={comments.open}
            count={comments.view ? openCount(comments.view.threads) : null}
            onClick={() => comments.setOpen(!comments.open)}
          />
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
      <OldVersionBanner data={data} slide={slideNumber(shownSlide)} />
      <div className="vbody">
        <main className="stagewrap" ref={stageWrap}>
          {stage.src && stage.show === "site" ? (
            <DeckStage
              key={data.shown}
              src={stage.src}
              title={data.title}
              frameRef={frame}
              slideKey={slide?.key ?? null}
              overlay={overlay}
              onReady={setStageReady}
            />
          ) : stage.src && stage.show === "images" ? (
            <ImageStage
              key={data.shown}
              slides={stage.slides ?? []}
              title={data.title}
              index={page.index}
              onLoad={onPagedLoad}
              onTouch={onPagedTouch}
              overlay={overlay}
              onReady={setStageReady}
            />
          ) : stage.src ? (
            <PdfStage
              key={data.shown}
              src={stage.src}
              title={data.title}
              index={page.index}
              onLoad={onPagedLoad}
              onTouch={onPagedTouch}
              overlay={overlay}
              onReady={setStageReady}
            />
          ) : (
            <div className="stage">
              {stage.show === "images" ? (
                <div className="stage-note">
                  <p>The pictures of this version could not be found.</p>
                </div>
              ) : (
                <PptxNote download={download} />
              )}
            </div>
          )}
          {popover}
        </main>
        {ui.showing && panel}
      </div>
      {stage.src && (
        <ViewerFooter
          slide={shownSlide}
          bounded={paged}
          comments={comments.enabled}
          onNav={nav}
        />
      )}
    </div>
  );
}

const DECK_KEYS = {
  f: "fullscreen",
  r: "remote",
  c: "comments",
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

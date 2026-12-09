import { useCallback, useEffect, useRef, useState } from "react";
import type { ThreadView } from "@/db/comments";
import {
  type Draft,
  draftAt,
  escapeStep,
  hasTypedText,
} from "@/lib/comments/ui-rules";
import { threadsOnSlide } from "@/lib/comments/view-state";
import type { useComments } from "./use-comments";
import type { SlideInfo } from "./viewer-footer";

export type { Draft };

type Comments = ReturnType<typeof useComments>;
type Spot = { x: number; y: number };

// The panel, pins and place mode of the viewer, on top of the comments data.
export function useCommentUi({
  comments,
  slide,
  paged,
  fullscreen,
  stageReady,
  openComment,
  goToSlide,
}: {
  comments: Comments;
  slide: SlideInfo | null;
  paged: boolean;
  fullscreen: boolean;
  stageReady: boolean;
  openComment: string | null;
  goToSlide: (index: number) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const { setOpen, setPlacing, setActive } = comments;
  const showing = comments.enabled && comments.open && !fullscreen;
  const slideKey = slide?.key ?? null;
  const canPlace = slide !== null && stageReady && comments.canWrite;

  const cancel = useCallback(() => {
    setDraft(null);
    setPlacing(false);
  }, [setPlacing]);

  useEffect(() => {
    if (!showing) setPlacing(false);
  }, [showing, setPlacing]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new slide drops the draft made on the old one
  useEffect(() => setDraft(null), [slideKey]);
  useOpenedThread(comments, openComment, paged && slide !== null, goToSlide);

  // A refused guest is asked for the email again; a draft could only fail.
  useEffect(() => {
    if (!comments.canWrite) cancel();
  }, [comments.canWrite, cancel]);

  // Place mode needs the pin layer, which the stage draws only once the slide is on screen.
  useEffect(() => {
    if (!canPlace) setPlacing(false);
  }, [canPlace, setPlacing]);

  // The key handlers read this, so they stay the same functions and the viewer's
  // key and message listeners are not re-attached on every render.
  const state = {
    showing,
    canPlace,
    placing: comments.placing,
    draft,
    enabled: comments.enabled,
    open: comments.open,
    fullscreen,
  };
  const latest = useRef(state);
  latest.current = state;

  const startPlacing = useCallback(() => {
    if (!latest.current.canPlace) return;
    if (hasTypedText(latest.current.draft)) return focusDraft();
    setDraft(null);
    setPlacing(true);
  }, [setPlacing]);

  const typeDraft = useCallback(
    (body: string) => setDraft((d) => d && { ...d, body }),
    [],
  );

  const place = (spot: Spot) => {
    if (!slide) return;
    setDraft(draftAt(slide, spot));
    setPlacing(false);
  };

  const select = (thread: ThreadView) => {
    setActive(thread.id);
    if (paged && thread.slideIndex !== null) goToSlide(thread.slideIndex);
  };

  const close = useCallback(() => setOpen(false), [setOpen]);

  // Returns false when the viewer should handle Esc itself.
  const escapeKey = useCallback((): boolean => {
    const step = escapeStep(latest.current);
    if (step === "cancel") cancel();
    else if (step === "close") close();
    return step !== "pass";
  }, [cancel, close]);

  const toggleKey = useCallback(() => {
    const { enabled, fullscreen, open } = latest.current;
    if (!enabled || fullscreen) return;
    if (open) startPlacing();
    else setOpen(true);
  }, [startPlacing, setOpen]);

  const pins =
    showing && comments.view
      ? threadsOnSlide(comments.view.threads, slideKey, comments.showResolved)
      : [];

  return {
    showing,
    canPlace,
    draft: draft?.slideKey === slideKey ? draft : null,
    pins,
    startPlacing,
    cancel,
    close,
    place,
    typeDraft,
    select,
    pick: setActive,
    escapeKey,
    toggleKey,
  };
}

function focusDraft() {
  document.querySelector<HTMLTextAreaElement>(".cdraft textarea")?.focus();
}

// A ?comment= link opens the panel on its thread; paged decks also turn to its slide.
function useOpenedThread(
  comments: Comments,
  openComment: string | null,
  ready: boolean,
  goToSlide: (index: number) => void,
) {
  const turned = useRef(false);
  const revealed = useRef(false);
  const { setShowResolved } = comments;
  const threads = comments.view?.threads;
  const opened = threads?.find((t) => t.id === openComment);

  // A resolved thread is filtered out of the list and the pins until shown.
  useEffect(() => {
    if (revealed.current || !opened) return;
    revealed.current = true;
    if (opened.resolved) setShowResolved(true);
  }, [opened, setShowResolved]);

  useEffect(() => {
    if (turned.current || !ready || !opened) return;
    turned.current = true;
    if (opened.slideIndex !== null) goToSlide(opened.slideIndex);
  }, [opened, ready, goToSlide]);
}

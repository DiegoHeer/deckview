import { useCallback, useEffect, useRef, useState } from "react";
import type { ThreadView } from "@/db/comments";
import type { Mark } from "@/lib/comments/gesture";
import {
  type Draft,
  draftAt,
  escapeStep,
  moveDraft,
  toggleStep,
} from "@/lib/comments/ui-rules";
import { threadsOnSlide } from "@/lib/comments/view-state";
import type { useComments } from "./use-comments";
import type { SlideInfo } from "./viewer-footer";

export type { Draft };

type Comments = ReturnType<typeof useComments>;
export type SlideSpot = Pick<ThreadView, "slideKey" | "slideIndex">;

// The panel, the comments on the slide and the draft of the viewer, on top of the comments data.
export function useCommentUi({
  comments,
  slide,
  fullscreen,
  stageReady,
  openComment,
  goTo,
}: {
  comments: Comments;
  slide: SlideInfo | null;
  fullscreen: boolean;
  stageReady: boolean;
  openComment: string | null;
  goTo: (spot: SlideSpot) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const { setOpen, setActive } = comments;
  const showing = comments.enabled && comments.open && !fullscreen;
  const slideKey = slide?.key ?? null;
  // The comment layer needs the slide on screen, which the stage reports once drawn.
  const placing = showing && slide !== null && stageReady && comments.canWrite;

  const cancel = useCallback(() => setDraft(null), []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new slide drops the draft made on the old one
  useEffect(() => setDraft(null), [slideKey]);
  useOpenedThread(comments, openComment, slide !== null, goTo);

  // A refused guest is asked for the email again; a draft could only fail.
  useEffect(() => {
    if (!comments.canWrite) cancel();
  }, [comments.canWrite, cancel]);

  // The key handlers read this, so they stay the same functions and the viewer's
  // key and message listeners are not re-attached on every render.
  const state = {
    showing,
    draft,
    enabled: comments.enabled,
    open: comments.open,
    fullscreen,
  };
  const latest = useRef(state);
  latest.current = state;

  const typeDraft = useCallback(
    (body: string) => setDraft((d) => d && { ...d, body }),
    [],
  );

  // A new spot moves an open draft, so its text is kept.
  const place = (mark: Mark) => {
    if (!slide) return;
    setDraft((d) => (d ? moveDraft(d, slide, mark) : draftAt(slide, mark)));
    focusDraft();
  };

  const select = (thread: ThreadView) => {
    setActive(thread.id);
    goTo(thread);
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
    if (!latest.current.enabled || latest.current.fullscreen) return;
    const step = toggleStep(latest.current);
    if (step === "focus-draft") focusDraft();
    else if (step === "open") setOpen(true);
    else {
      cancel();
      close();
    }
  }, [setOpen, cancel, close]);

  const pins =
    showing && comments.view
      ? threadsOnSlide(comments.view.threads, slideKey, comments.showResolved)
      : [];

  return {
    showing,
    placing,
    draft: draft?.slideKey === slideKey ? draft : null,
    pins,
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
  document.querySelector<HTMLTextAreaElement>(".cpop textarea")?.focus();
}

// A ?comment= link opens the panel on its thread and turns to its slide.
function useOpenedThread(
  comments: Comments,
  openComment: string | null,
  ready: boolean,
  goTo: (spot: SlideSpot) => void,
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
    goTo(opened);
  }, [opened, ready, goTo]);
}

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  changeGuestCommentAction,
  loadGuestCommentsAction,
  regateAction,
} from "@/app/s/[name]/comment-actions";
import type {
  CommentChange,
  CommentsResult,
  CommentsView,
} from "@/lib/comments/service";
import { whenVisitSettled } from "@/lib/visit-ready";
import { changeCommentAction, loadCommentsAction } from "./comment-actions";
import type { CommentsAccess } from "./load";

type Tab = "slide" | "all";
type ChangeOutcome = { ok: boolean; error?: string };

type Options = {
  access: CommentsAccess | null;
  deckId: string;
  version: number;
  openComment: string | null;
};

type Backend = {
  load(version: number): Promise<CommentsResult>;
  change(version: number, change: CommentChange): Promise<CommentsResult>;
};

export const LOAD_FAILED = "Could not load the comments.";

function teamBackend(deckId: string): Backend {
  return {
    load: (version) => loadCommentsAction(deckId, version),
    change: (version, change) => changeCommentAction(deckId, version, change),
  };
}

// The guest's cookies come from the visit call, so the first load waits for it.
function guestBackend(link: string): Backend {
  return {
    load: async (version) => {
      await whenVisitSettled(link);
      return loadGuestCommentsAction(link, version);
    },
    change: (version, change) =>
      changeGuestCommentAction(link, version, change),
  };
}

// Regate has no backend: the panel is shown only to ask for the email again.
function backendFor(
  access: CommentsAccess | null,
  deckId: string,
): Backend | null {
  if (access?.mode === "team") return teamBackend(deckId);
  if (access?.mode === "guest") return guestBackend(access.link);
  return null;
}

function useBackend(access: CommentsAccess | null, deckId: string) {
  const mode = access?.mode ?? null;
  const link = access && "link" in access ? access.link : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: mode and link are what identify the access
  return useMemo(() => backendFor(access, deckId), [mode, link, deckId]);
}

// Only in regate mode: clears the gate cookie, then the page renders the gate again.
function useRegate(access: CommentsAccess | null, refresh: () => void) {
  const link = access?.mode === "regate" ? access.link : null;
  const run = useCallback(async () => {
    if (link === null) return;
    await regateAction(link);
    refresh();
  }, [link, refresh]);
  return link === null ? null : run;
}

export function useComments({ access, deckId, version, openComment }: Options) {
  const backend = useBackend(access, deckId);
  const router = useRouter();
  const enabled = access !== null;
  const guestEmail = access?.mode === "guest" ? access.email : null;
  const regate = useRegate(access, router.refresh);
  const [view, setView] = useState<CommentsView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(openComment !== null);
  const [placing, setPlacing] = useState(false);
  const [tab, setTab] = useState<Tab>(openComment ? "all" : "slide");
  const [showResolved, setShowResolved] = useState(false);
  const [active, setActive] = useState<string | null>(openComment);
  const loadEpoch = useRef(0);
  const changeSeq = useRef(0);
  const shownVersion = useRef(version);

  useEffect(() => {
    if (shownVersion.current === version) return;
    shownVersion.current = version;
    setActive(null);
    setPlacing(false);
  }, [version]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt re-runs the load on retry
  useEffect(() => {
    if (!backend) return;
    let stale = false;
    setView(null);
    setLoadError(null);
    backend
      .load(version)
      .then((result) => {
        if (stale) return;
        if (result.ok) setView(result.view);
        else setLoadError(result.error);
      })
      .catch(() => {
        if (!stale) setLoadError(LOAD_FAILED);
      });
    return () => {
      stale = true;
      loadEpoch.current += 1;
    };
  }, [backend, version, attempt]);

  const change = useCallback(
    async (c: CommentChange): Promise<ChangeOutcome> => {
      if (!backend) return { ok: false };
      const request = ++changeSeq.current;
      const epoch = loadEpoch.current;
      setBusy(true);
      try {
        const result = await backend.change(version, c);
        if (result.ok && epoch === loadEpoch.current) {
          setView(result.view);
          setLoadError(null);
        }
        return result.ok ? { ok: true } : { ok: false, error: result.error };
      } catch {
        return { ok: false };
      } finally {
        if (request === changeSeq.current) setBusy(false);
      }
    },
    [backend, version],
  );

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    enabled,
    canWrite: backend !== null,
    guestEmail,
    regate,
    view,
    loadError,
    busy,
    open,
    setOpen,
    placing,
    setPlacing,
    tab,
    setTab,
    showResolved,
    setShowResolved,
    active,
    setActive,
    change,
    retry,
  };
}

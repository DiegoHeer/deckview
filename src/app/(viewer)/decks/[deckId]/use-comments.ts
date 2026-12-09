"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CommentChange,
  CommentsResult,
  CommentsView,
} from "@/lib/comments/service";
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
  load(deckId: string, version: number): Promise<CommentsResult>;
  change(
    deckId: string,
    version: number,
    change: CommentChange,
  ): Promise<CommentsResult>;
};

const TEAM_BACKEND: Backend = {
  load: loadCommentsAction,
  change: changeCommentAction,
};

// Only the team has comment actions so far; other access shows no comments.
function backendFor(access: CommentsAccess | null): Backend | null {
  return access?.mode === "team" ? TEAM_BACKEND : null;
}

export function useComments({ access, deckId, version, openComment }: Options) {
  const backend = backendFor(access);
  const enabled = backend !== null;
  const [view, setView] = useState<CommentsView | null>(null);
  const [failed, setFailed] = useState(false);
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
    setFailed(false);
    backend
      .load(deckId, version)
      .then((result) => {
        if (stale) return;
        if (result.ok) setView(result.view);
        else setFailed(true);
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
      loadEpoch.current += 1;
    };
  }, [backend, deckId, version, attempt]);

  const change = useCallback(
    async (c: CommentChange): Promise<ChangeOutcome> => {
      if (!backend) return { ok: false };
      const request = ++changeSeq.current;
      const epoch = loadEpoch.current;
      setBusy(true);
      try {
        const result = await backend.change(deckId, version, c);
        if (result.ok && epoch === loadEpoch.current) {
          setView(result.view);
          setFailed(false);
        }
        return result.ok ? { ok: true } : { ok: false, error: result.error };
      } catch {
        return { ok: false };
      } finally {
        if (request === changeSeq.current) setBusy(false);
      }
    },
    [backend, deckId, version],
  );

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    enabled,
    view,
    failed,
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

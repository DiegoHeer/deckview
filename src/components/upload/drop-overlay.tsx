"use client";

import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import type { UploadTarget } from "./upload-provider";

// Cards that take a new version carry these data attributes.
function targetUnder(node: EventTarget | null): UploadTarget | undefined {
  const card =
    node instanceof Element
      ? node.closest<HTMLElement>("[data-drop-deck]")
      : null;
  if (!card?.dataset.dropDeck) return undefined;
  return {
    deckId: card.dataset.dropDeck,
    title: card.dataset.dropTitle ?? "",
    nextVersion: Number(card.dataset.dropNext),
  };
}

const hasFiles = (e: DragEvent) =>
  e.dataTransfer?.types.includes("Files") ?? false;

// Off the workspace (enabled false) a drop does nothing, but the browser
// still must not open the file and leave DeckView.
export function DropOverlay({
  enabled,
  onDrop,
  onHoverDeck,
}: {
  enabled: boolean;
  onDrop: (files: File[], target?: UploadTarget) => void;
  onHoverDeck: (deckId: string | null) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [target, setTarget] = useState<UploadTarget>();
  const depth = useRef(0);

  useEffect(() => {
    const reset = () => {
      depth.current = 0;
      setVisible(false);
      setTarget(undefined);
      onHoverDeck(null);
    };
    const enter = (e: DragEvent) => {
      if (!enabled || !hasFiles(e)) return;
      depth.current += 1;
      setVisible(true);
    };
    const leave = (e: DragEvent) => {
      if (!enabled || !hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) reset();
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (!enabled) return;
      const hovered = targetUnder(e.target);
      setTarget((current) =>
        current?.deckId === hovered?.deckId ? current : hovered,
      );
      onHoverDeck(hovered?.deckId ?? null);
    };
    const drop = (e: DragEvent) => {
      reset();
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      if (enabled) onDrop(files, targetUnder(e.target));
    };
    document.addEventListener("dragenter", enter);
    document.addEventListener("dragleave", leave);
    document.addEventListener("dragover", over);
    document.addEventListener("drop", drop);
    return () => {
      document.removeEventListener("dragenter", enter);
      document.removeEventListener("dragleave", leave);
      document.removeEventListener("dragover", over);
      document.removeEventListener("drop", drop);
    };
  }, [enabled, onDrop, onHoverDeck]);

  if (!visible) return null;
  // Layers: dim (z-30) < the card under the file (z-40) < its pill (z-[45]).
  return (
    <>
      <div className="pointer-events-none fixed inset-2.5 z-30 grid place-items-center rounded-xl border-2 border-dashed border-ac bg-[color-mix(in_srgb,var(--bg)_70%,transparent)] text-center">
        {!target && <IdleMessage />}
      </div>
      {target && <TargetPill target={target} />}
    </>
  );
}

function IdleMessage() {
  return (
    <div className="flex flex-col items-center gap-1">
      <Logo size={44} loading />
      <b className="text-xl font-semibold">Drop to upload</b>
      <small className="text-mu">
        Pictures dropped together become one deck
      </small>
      <small className="text-mu">Drop on a card to add a new version</small>
    </div>
  );
}

function TargetPill({ target }: { target: UploadTarget }) {
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[45] flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-full border border-bd bg-bg px-3.5 py-1.5 shadow-pop">
      <Logo size={20} loading />
      <b className="truncate text-sm font-medium">
        Drop on “{target.title}” to add v{target.nextVersion}
      </b>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { WorkspaceDeck } from "@/db/decks";
import { reportClientError } from "@/lib/client-errors/report";
import type { Show } from "@/lib/formats/registry";
import { captureImageThumbnail } from "@/lib/thumbnail/capture-image";
import { capturePdfThumbnail } from "@/lib/thumbnail/capture-pdf";
import { captureSiteThumbnail } from "@/lib/thumbnail/capture-site";
import {
  forgetDecksWithPicture,
  pendingThumbnails,
  thumbnailKey,
} from "@/lib/thumbnail/pending";
import { thumbnailUrl } from "@/lib/thumbnail/url";
import {
  type ThumbnailSource,
  thumbnailSourceAction,
} from "./thumbnail-actions";

const TIME_LIMIT_MS = 15_000;

export function ThumbnailMaker({ decks }: { decks: WorkspaceDeck[] }) {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);
  const tried = useRef(new Set<string>());
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);

  // `attempts` re-runs this after a failure too, so the next deck still gets its turn.
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempts is the retrigger
  useEffect(() => {
    forgetDecksWithPicture(decks, tried.current);
    if (busy.current) return;
    const [next] = pendingThumbnails(decks, tried.current);
    if (!next) return;
    const key = thumbnailKey(next);
    tried.current.add(key);
    busy.current = true;
    makeThumbnail(next.id, abort).then(({ saved, unmounted }) => {
      busy.current = false;
      if (unmounted) tried.current.delete(key);
      if (saved) router.refresh();
      setAttempts((n) => n + 1);
    });
  }, [decks, attempts, router]);

  useEffect(() => () => abort.current?.abort("unmounted"), []);

  return null;
}

type Outcome = { saved: boolean; unmounted: boolean };

async function makeThumbnail(
  deckId: string,
  abort: { current: AbortController | null },
): Promise<Outcome> {
  const controller = new AbortController();
  abort.current = controller;
  const timer = setTimeout(() => controller.abort(), TIME_LIMIT_MS);
  try {
    const source = await thumbnailSourceAction(deckId);
    const saved =
      source && (await captureAndUpload(deckId, source, controller.signal));
    return { saved: Boolean(saved), unmounted: false };
  } catch (error) {
    const unmounted = controller.signal.reason === "unmounted";
    if (!unmounted) reportClientError("thumbnail", error);
    return { saved: false, unmounted };
  } finally {
    clearTimeout(timer);
    abort.current = null;
  }
}

const CAPTURE: Record<
  Show,
  (src: string, signal: AbortSignal) => Promise<Blob>
> = {
  site: captureSiteThumbnail,
  pdf: capturePdfThumbnail,
  images: captureImageThumbnail,
};

async function captureAndUpload(
  deckId: string,
  source: ThumbnailSource,
  signal: AbortSignal,
): Promise<boolean> {
  const blob = await CAPTURE[source.show](source.src, signal);
  const response = await fetch(thumbnailUrl(deckId, source.version), {
    method: "POST",
    body: blob,
    signal,
  });
  if (response.status === 201 || response.status === 409) return true;
  reportClientError(
    "thumbnail",
    `Thumbnail upload for deck ${deckId} got ${response.status}`,
  );
  return false;
}

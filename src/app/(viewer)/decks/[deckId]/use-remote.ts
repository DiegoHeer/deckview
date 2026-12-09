"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useNotify } from "@/components/toast";
import type { NavDir, RemoteEvent } from "@/lib/remote/hub";
import type { PairQr } from "@/lib/remote/pair-qr";
import type { SlideInfo } from "./viewer-footer";

export type RemoteStatus = "off" | "pairing" | "on";

type Room = { roomId: string; screenKey: string };

const BUSY = "Too many remotes are open. Try again in a few minutes.";
const FAILED = "The remote did not start. Try again.";

// The screen side of a phone remote. A reload drops the room key on purpose:
// the server ends the room 15 s after the stream closes, and the phone sees it.
export function useRemote(opts: {
  createUrl: string;
  deckId: string;
  version: number;
  slide: SlideInfo | null;
  notes: string | null;
  onNav: (dir: NavDir) => void;
}) {
  const { createUrl, deckId, version, slide, notes } = opts;
  const notify = useNotify();
  const [status, setStatus] = useState<RemoteStatus>("off");
  const [qr, setQr] = useState<PairQr | null>(null);
  const room = useRef<Room | null>(null);
  const starting = useRef(false);
  const source = useRef<EventSource | null>(null);
  const statusRef = useRef(status);
  const onNav = useRef(opts.onNav);

  useEffect(() => {
    onNav.current = opts.onNav;
    statusRef.current = status;
  });

  const stop = useCallback(() => {
    source.current?.close();
    source.current = null;
    room.current = null;
    setQr(null);
    setStatus("off");
  }, []);

  const onEvent = useCallback(
    (event: RemoteEvent) => {
      if (event.type === "paired") {
        setQr(null);
        setStatus("on");
      } else if (event.type === "nav") {
        onNav.current(event.dir);
      } else if (event.type === "ended") {
        if (statusRef.current === "on") notify("Remote ended");
        stop();
      }
    },
    [notify, stop],
  );

  const start = useCallback(async () => {
    if (room.current || starting.current) return;
    starting.current = true;
    const response = await post(createUrl, { deckId }).finally(() => {
      starting.current = false;
    });
    if (!response?.ok) {
      notify(response?.status === 429 ? BUSY : FAILED, true);
      return;
    }
    const data = (await response.json()) as Room & PairQr;
    room.current = { roomId: data.roomId, screenKey: data.screenKey };
    setQr({ pairUrl: data.pairUrl, qrSvg: data.qrSvg });
    setStatus("pairing");
    const stream = new EventSource(
      `/api/remote/${data.roomId}/screen?key=${encodeURIComponent(data.screenKey)}`,
    );
    stream.onmessage = (e) => onEvent(JSON.parse(e.data) as RemoteEvent);
    // A 404 (room gone) closes the stream for good; a network drop retries.
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) {
        onEvent({ type: "ended" });
      }
    };
    source.current = stream;
  }, [createUrl, deckId, notify, onEvent]);

  const pairAnother = useCallback(async () => {
    const r = room.current;
    if (!r) return;
    const response = await post(`/api/remote/${r.roomId}/code`, {
      key: r.screenKey,
    });
    if (response?.ok) setQr((await response.json()) as PairQr);
    else notify(FAILED, true);
  }, [notify]);

  const end = useCallback(() => {
    const r = room.current;
    if (r) post(`/api/remote/${r.roomId}/end`, { key: r.screenKey });
    stop();
  }, [stop]);

  // Closing the QR dialog before any phone paired gives the room back; after
  // that, it only cancels the spare code, so nobody else can take over.
  const closeQr = useCallback(() => {
    const r = room.current;
    if (statusRef.current === "pairing") return end();
    setQr(null);
    if (r) post(`/api/remote/${r.roomId}/code`, { key: r.screenKey }, "DELETE");
  }, [end]);

  useEffect(() => () => source.current?.close(), []);

  useEffect(() => {
    const r = room.current;
    if (status === "off" || !r || !slide) return;
    const { key, index, count } = slide;
    post(`/api/remote/${r.roomId}/slide`, {
      key: r.screenKey,
      slide: { version, key, index, count, ...(notes ? { notes } : {}) },
    });
  }, [status, version, slide, notes]);

  return { status, qr, start, pairAnother, end, closeQr };
}

export type Remote = ReturnType<typeof useRemote>;

async function post(
  url: string,
  body: unknown,
  method = "POST",
): Promise<Response | null> {
  try {
    return await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    });
  } catch {
    return null;
  }
}

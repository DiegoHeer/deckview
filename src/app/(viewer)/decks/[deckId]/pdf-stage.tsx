"use client";

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { type TouchEvent, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { type Point, type TouchAction, touchAction } from "@/lib/pdf-nav";

type Size = { width: number; height: number };

export function PdfStage({
  src,
  title,
  index,
  onLoad,
  onTouch,
}: {
  src: string;
  title: string;
  index: number;
  onLoad: (count: number) => void;
  onTouch: (action: TouchAction) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<Point | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const size = useSize(stage);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  const loaded = useRef<ReturnType<typeof loadPdf> | null>(null);

  useEffect(() => {
    // The whole file is in memory once loaded: a refreshed link changes nothing.
    if (doc) return;
    let gone = false;
    const task = loadPdf(src);
    task.promise.then(
      (pdf) => {
        if (gone) return;
        loaded.current = task;
        setFailed(false);
        setDoc(pdf);
        onLoadRef.current(pdf.numPages);
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      if (loaded.current !== task) task.destroy();
    };
  }, [src, doc]);

  useEffect(() => () => loaded.current?.destroy(), []);

  useEffect(() => {
    if (!doc || !size || !canvas.current) return;
    const target = canvas.current;
    let gone = false;
    let render: RenderTask | undefined;
    doc
      .getPage(index + 1)
      .then(async (page) => {
        if (gone) return;
        const base = page.getViewport({ scale: 1 });
        const fit = Math.min(
          size.width / base.width,
          size.height / base.height,
        );
        const viewport = page.getViewport({
          scale: fit * (window.devicePixelRatio || 1),
        });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        target.style.width = `${base.width * fit}px`;
        target.style.height = `${base.height * fit}px`;
        render = page.render({ canvas: target, viewport });
        try {
          await render.promise;
        } finally {
          page.cleanup();
        }
        if (!gone) setDrawn(true);
      })
      .catch((error: unknown) => {
        if (gone || isCancelled(error)) return;
        console.error("Could not draw the slide", error);
        setFailed(true);
      });
    return () => {
      gone = true;
      render?.cancel();
    };
  }, [doc, index, size]);

  const touchStart = (e: TouchEvent) => {
    const t = e.touches.length === 1 ? e.touches[0] : null;
    start.current = t && relative(stage.current, t);
  };
  const touchEnd = (e: TouchEvent) => {
    const from = start.current;
    start.current = null;
    if (!from || e.changedTouches.length !== 1 || !stage.current) return;
    const to = relative(stage.current, e.changedTouches[0]);
    const action = touchAction(from, to, stage.current.clientWidth);
    if (!action) return;
    e.preventDefault();
    onTouch(action);
  };

  const count = doc?.numPages ?? 0;
  return (
    <div
      ref={stage}
      className="stage pdf"
      data-pdf={src}
      data-slide-key={doc ? String(index) : undefined}
      onTouchStart={touchStart}
      onTouchEnd={touchEnd}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={
          count
            ? `${title}, slide ${index + 1} of ${count}`
            : `${title}, loading`
        }
      />
      {failed ? (
        <div className="stage-note">
          <p>The slides could not be loaded. Reload the page to try again.</p>
        </div>
      ) : (
        !drawn && (
          <div className="loadscr">
            <div>
              <Logo size={44} loading />
              Opening deck…
            </div>
          </div>
        )
      )}
    </div>
  );
}

// pdf.js touches browser globals when it loads, so it is imported on demand.
function loadPdf(src: string) {
  let destroyed = false;
  let inner: { destroy: () => Promise<void> } | undefined;
  const promise = import("pdfjs-dist").then((pdfjs) => {
    if (destroyed) throw new Error("destroyed");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    const task = pdfjs.getDocument({ url: src, enableXfa: false });
    inner = task;
    return task.promise;
  });
  return {
    promise,
    destroy: () => {
      destroyed = true;
      inner?.destroy();
    },
  };
}

function isCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === "RenderingCancelledException";
}

function useSize(ref: React.RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function relative(
  el: HTMLElement | null,
  t: { clientX: number; clientY: number },
): Point {
  const box = el?.getBoundingClientRect();
  return { x: t.clientX - (box?.left ?? 0), y: t.clientY - (box?.top ?? 0) };
}

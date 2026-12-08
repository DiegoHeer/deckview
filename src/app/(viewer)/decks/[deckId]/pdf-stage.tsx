"use client";

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  type CSSProperties,
  type TouchEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Logo } from "@/components/logo";
import { type Point, type TouchAction, touchAction } from "@/lib/pdf-nav";
import { loadPdf } from "@/lib/pdfjs";
import { fitInto, pageRatio, type Size } from "@/lib/slide-fit";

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
  const [ratio, setRatio] = useState<string | null>(null);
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
        const shape = pageRatio(base);
        if (shape !== ratio) {
          setRatio(shape);
          return;
        }
        // Wait for the box to take the new shape, so the slide is not drawn at the old size.
        if (!hasShape(size, base)) return;
        const fit = fitInto(base, size);
        const viewport = page.getViewport({
          scale: (fit.width / base.width) * (window.devicePixelRatio || 1),
        });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        target.style.width = `${fit.width}px`;
        target.style.height = `${fit.height}px`;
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
  }, [doc, index, size, ratio]);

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
      style={ratio ? ({ "--ratio": ratio } as CSSProperties) : undefined}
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

function hasShape(box: Size, page: Size): boolean {
  const want = page.width / page.height;
  return Math.abs(box.width / box.height - want) < want * 0.02;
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

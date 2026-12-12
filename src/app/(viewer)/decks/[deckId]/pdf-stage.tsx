"use client";

import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Logo } from "@/components/logo";
import { reportClientError } from "@/lib/client-errors/report";
import type { TouchAction } from "@/lib/pdf-nav";
import { loadPdf } from "@/lib/pdfjs";
import { fitInto, pageRatio, type Size } from "@/lib/slide-fit";
import { useReportReady } from "./use-report-ready";
import { useStageTouch } from "./use-stage-touch";

export function PdfStage({
  src,
  title,
  index,
  onLoad,
  onTouch,
  overlay,
  onReady,
}: {
  src: string;
  title: string;
  index: number;
  onLoad: (count: number) => void;
  onTouch: (action: TouchAction) => void;
  overlay?: ReactNode;
  onReady?: (ready: boolean) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const [brokenSlide, setBrokenSlide] = useState<number | null>(null);
  const [ratio, setRatio] = useState<string | null>(null);
  const ahead = useRef<{ key: string; picture: HTMLCanvasElement } | null>(
    null,
  );
  const size = useSize(stage);
  const dpr = useDevicePixelRatio();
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
    const renders: RenderTask[] = [];
    const track = (task: RenderTask) => renders.push(task);

    const showSlide = async () => {
      const page = await doc.getPage(index + 1);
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
      const key = slideKey(index, fit, dpr);
      const cached = ahead.current?.key === key ? ahead.current.picture : null;
      if (cached) ahead.current = null;
      const picture = cached ?? (await paint(page, fit, dpr, track));
      if (!gone) {
        show(target, picture);
        setShown(index);
        setBrokenSlide(null);
      }
      release(picture);
      // Drawing ahead only saves time: when it fails, the slide on screen stays.
      if (!gone) await drawNextAhead(shape).catch(() => {});
    };

    const drawNextAhead = async (shape: string) => {
      if (index + 1 >= doc.numPages) return;
      const next = await doc.getPage(index + 2);
      if (gone) return;
      const base = next.getViewport({ scale: 1 });
      if (pageRatio(base) !== shape) return;
      const fit = fitInto(base, size);
      const key = slideKey(index + 1, fit, dpr);
      if (ahead.current?.key === key) return;
      const picture = await paint(next, fit, dpr, track);
      if (gone) return release(picture);
      if (ahead.current) release(ahead.current.picture);
      ahead.current = { key, picture };
    };

    showSlide().catch((error: unknown) => {
      if (gone || isCancelled(error)) return;
      reportClientError("pdf-slide", error);
      release(target);
      setBrokenSlide(index);
    });
    return () => {
      gone = true;
      for (const task of renders) task.cancel();
    };
  }, [doc, index, size, ratio, dpr]);

  const touch = useStageTouch(stage, onTouch);

  const count = doc?.numPages ?? 0;
  const ready = shown === index && brokenSlide !== index && !failed;
  useReportReady(ready, onReady);
  return (
    <div
      ref={stage}
      className="stage pdf"
      style={ratio ? ({ "--ratio": ratio } as CSSProperties) : undefined}
      data-pdf={src}
      data-slide-key={doc ? String(index) : undefined}
      data-drawn={shown ?? undefined}
      {...touch}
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
      <StageCover
        failed={failed}
        slideBroken={brokenSlide === index}
        loading={shown === null}
      />
      {ready && overlay}
    </div>
  );
}

export function StageCover({
  failed,
  slideBroken,
  loading,
}: {
  failed: boolean;
  slideBroken: boolean;
  loading: boolean;
}) {
  if (failed) {
    return (
      <div className="stage-note">
        <p>The slides could not be loaded. Reload the page to try again.</p>
      </div>
    );
  }
  if (slideBroken) {
    return (
      <div className="stage-note">
        <p>This slide could not be shown.</p>
      </div>
    );
  }
  if (!loading) return null;
  return (
    <div className="loadscr">
      <div>
        <Logo size={44} loading />
        Opening deck…
      </div>
    </div>
  );
}

function hasShape(box: Size, page: Size): boolean {
  const want = page.width / page.height;
  return Math.abs(box.width / box.height - want) < want * 0.02;
}

function slideKey(index: number, fit: Size, dpr: number): string {
  return `${index}@${fit.width}x${fit.height}@${dpr}`;
}

// pdf.js draws in steps; drawing off-screen keeps a half-drawn slide out of view.
async function paint(
  page: PDFPageProxy,
  fit: Size,
  dpr: number,
  track: (task: RenderTask) => void,
): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: (fit.width / base.width) * dpr,
  });
  const picture = document.createElement("canvas");
  picture.width = Math.floor(viewport.width);
  picture.height = Math.floor(viewport.height);
  const task = page.render({ canvas: picture, viewport });
  track(task);
  try {
    await task.promise;
  } catch (error) {
    release(picture);
    throw error;
  } finally {
    page.cleanup();
  }
  return picture;
}

// Resize and copy in one task, so the browser never paints the wiped canvas.
function show(target: HTMLCanvasElement, picture: HTMLCanvasElement) {
  target.width = picture.width;
  target.height = picture.height;
  target.getContext("2d")?.drawImage(picture, 0, 0);
}

// Safari caps the total canvas memory; a zero-size canvas gives its share back at once.
function release(picture: HTMLCanvasElement) {
  picture.width = 0;
  picture.height = 0;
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

// A sharper screen or a zoom can keep the box size, so the ResizeObserver misses it.
function useDevicePixelRatio(): number {
  const [dpr, setDpr] = useState(1);
  useEffect(() => {
    // A resolution query matches one value only, so each change watches the new one.
    let query: MediaQueryList;
    const watch = () => {
      const current = window.devicePixelRatio || 1;
      setDpr(current);
      query = window.matchMedia(`(resolution: ${current}dppx)`);
      query.addEventListener("change", watch, { once: true });
    };
    // At some zoom levels the exact query never matches; a zoom always resizes the window.
    const reread = () => setDpr(window.devicePixelRatio || 1);
    watch();
    window.addEventListener("resize", reread);
    return () => {
      query.removeEventListener("change", watch);
      window.removeEventListener("resize", reread);
    };
  }, []);
  return dpr;
}

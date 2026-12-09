"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";
import { loadPdf } from "@/lib/pdfjs";

// One document per version PDF and one picture per page and size, kept for
// the life of the tab: the bars re-open often, the PDFs do not change.
const documents = new Map<string, Promise<PDFDocumentProxy>>();
const pictures = new Map<string, Promise<string>>();

function documentOf(src: string): Promise<PDFDocumentProxy> {
  let doc = documents.get(src);
  if (!doc) {
    doc = loadPdf(src).promise;
    // A failed load (an expired link, say) may work after a page reload.
    doc.catch(() => documents.delete(src));
    documents.set(src, doc);
  }
  return doc;
}

async function drawPage(
  src: string,
  pageIndex: number,
  width: number,
): Promise<string> {
  const page = await (await documentOf(src)).getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const ratio = window.devicePixelRatio || 1;
  const viewport = page.getViewport({ scale: (width * ratio) / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  try {
    await page.render({ canvas, viewport }).promise;
  } finally {
    page.cleanup();
  }
  return canvas.toDataURL("image/png");
}

function pictureOf(src: string, pageIndex: number, width: number) {
  const key = `${src}#${pageIndex}@${width}`;
  let picture = pictures.get(key);
  if (!picture) {
    picture = drawPage(src, pageIndex, width);
    picture.catch(() => pictures.delete(key));
    pictures.set(key, picture);
  }
  return picture;
}

// A data URL of the page drawn `width` css px wide; null while it loads or
// when it cannot be drawn.
export function usePdfPage(
  src: string | null,
  pageIndex: number,
  width: number,
): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!src) return;
    let live = true;
    pictureOf(src, pageIndex, width).then(
      (next) => live && setUrl(next),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [src, pageIndex, width]);
  return url;
}

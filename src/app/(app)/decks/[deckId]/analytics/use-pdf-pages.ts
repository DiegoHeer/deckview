"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";
import { createPdfCache } from "@/lib/pdf-cache";
import { loadPdf } from "@/lib/pdfjs";

const MAX_DOCUMENTS = 3;

// Documents per version, a few at a time; pictures per page, size and pixel
// ratio, kept for the life of the tab: the PDFs never change.
const documents = createPdfCache<PDFDocumentProxy>(loadPdf, MAX_DOCUMENTS);
const pictures = new Map<string, Promise<string>>();

export type PdfSource = { id: string; src: string };

async function drawPage(
  pdf: PdfSource,
  pageIndex: number,
  width: number,
  ratio: number,
): Promise<string> {
  const doc = await documents.get(pdf.id, pdf.src);
  const page = await doc.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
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

function pictureOf(pdf: PdfSource, pageIndex: number, width: number) {
  const ratio = window.devicePixelRatio || 1;
  const key = `${pdf.id}#${pageIndex}@${width}x${ratio}`;
  let picture = pictures.get(key);
  if (!picture) {
    picture = drawPage(pdf, pageIndex, width, ratio);
    picture.catch(() => pictures.delete(key));
    pictures.set(key, picture);
  }
  return picture;
}

// A data URL of the page drawn `width` css px wide; null while it loads or
// when it cannot be drawn.
export function usePdfPage(
  pdf: PdfSource | null,
  pageIndex: number,
  width: number,
): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!pdf) return;
    let live = true;
    pictureOf(pdf, pageIndex, width).then(
      (next) => live && setUrl(next),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [pdf, pageIndex, width]);
  return url;
}

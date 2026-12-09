"use client";

import { useState } from "react";
import { type PdfSource, usePdfPage } from "./use-pdf-pages";

const WIDTH = 72;

// Where a version's slide pictures come from: its PDF, or one file per slide.
export type PictureSource = { pdf: PdfSource } | { images: string[] };

// A small picture of one slide; the slide number while it loads or fails.
export function SlidePicture({
  source,
  index,
}: {
  source: PictureSource;
  index: number;
}) {
  const drawn = usePdfPage("pdf" in source ? source.pdf : null, index, WIDTH);
  const url = "images" in source ? (source.images[index] ?? null) : drawn;
  // An expired link (a tab left open past 12 h) breaks the image.
  const [broken, setBroken] = useState<string | null>(null);
  const label = `Slide ${index + 1}`;
  if (!url || broken === url) return <span>{label}</span>;
  return (
    // biome-ignore lint/performance/noImgElement: a drawn page or a deck file, not an asset next/image can serve
    <img
      src={url}
      alt={label}
      width={WIDTH}
      height={WIDTH * (9 / 16)}
      onError={() => setBroken(url)}
      className="aspect-video rounded-sm border border-bd bg-bg object-contain"
    />
  );
}

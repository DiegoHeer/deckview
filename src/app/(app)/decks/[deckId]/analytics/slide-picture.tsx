"use client";

import { usePdfPage } from "./use-pdf-pages";

const WIDTH = 72;

// Where a version's slide pictures come from: its PDF, or one file per slide.
export type PictureSource = { pdf: string } | { images: string[] };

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
  const label = `Slide ${index + 1}`;
  if (!url) return <span>{label}</span>;
  return (
    // biome-ignore lint/performance/noImgElement: a drawn page or a deck file, not an asset next/image can serve
    <img
      src={url}
      alt={label}
      width={WIDTH}
      height={WIDTH * (9 / 16)}
      className="aspect-video rounded-sm border border-bd bg-bg object-contain"
    />
  );
}

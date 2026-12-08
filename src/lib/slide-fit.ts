export type Size = { width: number; height: number };

export function pageRatio(page: Size): string {
  return `${page.width} / ${page.height}`;
}

export function fitInto(page: Size, box: Size): Size {
  const scale = Math.min(box.width / page.width, box.height / page.height);
  // The small margin keeps a float error such as 899.9999 from losing a pixel.
  return {
    width: Math.floor(page.width * scale + 1e-6),
    height: Math.floor(page.height * scale + 1e-6),
  };
}

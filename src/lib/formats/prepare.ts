import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type ConvertPptx, sanitizePptx } from "@/lib/upload/pptx";
import { extractZip } from "@/lib/upload/zip";
import type { DeckKind } from "./registry";

export type PrepareContext = { convertPptx: ConvertPptx };

// Builds what the viewer shows (site/ or render/) inside a version folder.
type Prepare = (
  dir: string,
  bytes: Uint8Array,
  ctx: PrepareContext,
) => Promise<void>;

export const PREPARE: Record<DeckKind, Prepare> = {
  html: async (dir, bytes) => {
    mkdirSync(join(dir, "site"));
    writeFileSync(join(dir, "site", "index.html"), bytes);
  },
  zip: async (dir, bytes) => {
    await extractZip(bytes, join(dir, "site"));
  },
  pptx: (dir, bytes, ctx) => renderPptx(join(dir, "render"), bytes, ctx),
};

async function renderPptx(
  dir: string,
  bytes: Uint8Array,
  { convertPptx }: PrepareContext,
): Promise<void> {
  mkdirSync(dir);
  const source = join(dir, "source.pptx");
  writeFileSync(source, sanitizePptx(bytes));
  try {
    await convertPptx(source, join(dir, "deck.pdf"));
  } finally {
    rmSync(source, { force: true });
  }
}

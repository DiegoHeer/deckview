import {
  copyFileSync,
  linkSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { UploadError } from "@/lib/upload/errors";
import { checkPdf } from "@/lib/upload/pdf";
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
  // The original is already in dir; the render links to it, not a copy.
  pdf: async (dir, bytes) => {
    await checkPdf(bytes);
    mkdirSync(join(dir, "render"));
    linkOrCopy(join(dir, "original.pdf"), join(dir, "render", "deck.pdf"));
  },
  photos: async () => {
    throw new UploadError("server_error");
  },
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

// Some mounts (SMB, exFAT, FUSE) have no hard links.
function linkOrCopy(from: string, to: string): void {
  try {
    linkSync(from, to);
  } catch {
    copyFileSync(from, to);
  }
}

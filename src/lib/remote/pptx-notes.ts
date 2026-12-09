import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { strFromU8, type UnzipFileInfo, unzipSync } from "fflate";
import type { Db } from "@/db/client";
import { listVersions } from "@/db/decks";
import { dataDir } from "@/lib/data-dir";
import { MAX_NOTES } from "@/lib/deck-serve/protocol";
import { withinLimits } from "@/lib/upload/pptx";

export type SlideNotes = { hidden: boolean; text: string };

const NEEDED =
  /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(_rels\/)?slide\d+\.xml(\.rels)?|notesSlides\/notesSlide\d+\.xml)$/;
const CACHE_SIZE = 50;

type Files = Record<string, Uint8Array>;
type Rel = { type: string; target: string };

// Speaker notes per slide, in show order. [] for a file it cannot read.
export function readPptxNotes(bytes: Uint8Array): SlideNotes[] {
  try {
    const limits = withinLimits();
    const files: Files = unzipSync(bytes, {
      filter: (file: UnzipFileInfo) => limits(file) && NEEDED.test(file.name),
    });
    const slides = rels(files, "ppt/presentation.xml");
    const order = [...xml(files, "ppt/presentation.xml").matchAll(SLIDE_ID)];
    return order.flatMap(([, id]) => {
      const path = slides.get(id)?.target;
      return path ? [slideNotes(files, path)] : [];
    });
  } catch {
    return [];
  }
}

// office2pdf may or may not leave hidden slides out of the PDF: the page count
// tells which.
export function noteForPage(
  slides: SlideNotes[],
  index: number,
  pageCount: number | undefined,
): string | null {
  const shown = slides.filter((s) => !s.hidden);
  const pages = pageCount === shown.length ? shown : slides;
  return pages[index]?.text || null;
}

const cache = new Map<string, SlideNotes[]>();

// Read from the kept original, once per version. null when it is no pptx.
export function pptxNotesFor(
  db: Db,
  deckId: string,
  version: number,
): SlideNotes[] | null {
  const row = listVersions(db, deckId).find((v) => v.number === version);
  if (row?.kind !== "pptx") return null;
  const cached = cache.get(row.id);
  if (cached) return cached;
  const bytes = readOriginal(join(dataDir(), row.filePath));
  // A failed read may pass (a disk hiccup): try again on the next slide.
  if (!bytes) return [];
  const notes = readPptxNotes(bytes);
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value ?? "");
  cache.set(row.id, notes);
  return notes;
}

function readOriginal(path: string): Uint8Array | null {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

const SLIDE_ID = /<p:sldId\b[^>]*\br:id="([^"]+)"/g;
const HIDDEN = /<p:sld\b[^>]*\bshow="(0|false)"/;
const SHAPE = /<p:sp\b[\s\S]*?<\/p:sp>/g;
const BODY_PLACEHOLDER = /<p:ph\b[^>]*\btype="body"/;
const PARAGRAPH = /<a:p\/>|<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/g;
const RUN = /<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>|<a:br\b[^>]*\/>/g;

function slideNotes(files: Files, path: string): SlideNotes {
  const hidden = HIDDEN.test(xml(files, path));
  const notes = [...rels(files, path).values()].find((r) =>
    r.type.endsWith("/notesSlide"),
  );
  return { hidden, text: notes ? bodyText(xml(files, notes.target)) : "" };
}

function bodyText(notesXml: string): string {
  const body = notesXml.match(SHAPE)?.find((s) => BODY_PLACEHOLDER.test(s));
  if (!body) return "";
  const lines = (body.match(PARAGRAPH) ?? []).map((p) =>
    [...p.matchAll(RUN)]
      .map(([run, text]) => text ?? (run ? "\n" : ""))
      .join(""),
  );
  return decode(lines.join("\n")).trim().slice(0, MAX_NOTES);
}

// The rels file of a part sits in _rels/ next to it; targets are relative to the part.
function rels(files: Files, part: string): Map<string, Rel> {
  const dir = posix.dirname(part);
  const path = `${dir}/_rels/${posix.basename(part)}.rels`;
  const map = new Map<string, Rel>();
  for (const [tag] of xml(files, path).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(tag, "Id");
    const target = attr(tag, "Target");
    if (!id || !target) continue;
    const resolved = target.startsWith("/")
      ? target.slice(1)
      : posix.normalize(`${dir}/${target}`);
    map.set(id, { type: attr(tag, "Type") ?? "", target: resolved });
  }
  return map;
}

function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
}

function xml(files: Files, path: string): string {
  const bytes = files[path];
  return bytes ? strFromU8(bytes) : "";
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

const MAX_CODE_POINT = 0x10ffff;

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code] ?? whole;
    const n =
      code[1].toLowerCase() === "x"
        ? Number.parseInt(code.slice(2), 16)
        : Number(code.slice(1));
    return n <= MAX_CODE_POINT ? String.fromCodePoint(n) : whole;
  });
}

import { MAX_NOTES } from "@/lib/deck-serve/protocol";
import { isNavDir } from "@/lib/nav-dir";
import type { NavDir, SlideState } from "./hub";

const MAX_TEXT = 200;
const MAX_SLIDE_KEY = 1_000;

type Fields = Record<string, unknown>;
export type SlideBody = Omit<SlideState, "notes"> & { notes?: string };

export function parseKeyBody(body: unknown): { key: string } | null {
  const key = text(fields(body)?.key);
  return key ? { key } : null;
}

export function parseNavBody(
  body: unknown,
): { key: string; dir: NavDir } | null {
  const key = parseKeyBody(body)?.key;
  const dir = fields(body)?.dir;
  if (!key || !isNavDir(dir)) return null;
  return { key, dir };
}

// The key is there only when the phone claims again after a reload.
export function parseClaimBody(
  body: unknown,
): { code: string; key: string | null } | null {
  const given = fields(body);
  const code = text(given?.code);
  if (!code) return null;
  if (given?.key === undefined) return { code, key: null };
  const key = text(given.key);
  return key ? { code, key } : null;
}

export function parseRoomBody(body: unknown): { deckId: string } | null {
  const deckId = text(fields(body)?.deckId);
  return deckId ? { deckId } : null;
}

export function parseSlideBody(
  body: unknown,
): { key: string; slide: SlideBody } | null {
  const key = parseKeyBody(body)?.key;
  const slide = fields(fields(body)?.slide);
  if (!key || !slide) return null;
  const { version, index, count, notes } = slide;
  const slideKey = typeof slide.key === "string" ? slide.key : null;
  if (
    !wholeAtLeast(version, 1) ||
    slideKey === null ||
    slideKey.length > MAX_SLIDE_KEY
  ) {
    return null;
  }
  if (index !== undefined && !wholeAtLeast(index, 0)) return null;
  if (count !== undefined && !wholeAtLeast(count, 1)) return null;
  if (
    notes !== undefined &&
    (typeof notes !== "string" || notes.length > MAX_NOTES)
  ) {
    return null;
  }
  return {
    key,
    slide: {
      version,
      key: slideKey,
      ...(index !== undefined && { index }),
      ...(count !== undefined && { count }),
      ...(notes !== undefined && { notes }),
    } as SlideBody,
  };
}

function fields(value: unknown): Fields | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Fields;
}

function text(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > MAX_TEXT)
    return null;
  return value;
}

function wholeAtLeast(value: unknown, min: number): value is number {
  return Number.isInteger(value) && (value as number) >= min;
}

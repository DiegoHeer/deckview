import { readFileSync } from "node:fs";
import type { Db } from "@/db/client";
import {
  type DeckAccess,
  deckAccess,
  listVersions,
  setThumbStamp,
} from "@/db/decks";
import type { DeckVersion } from "@/db/schema";
import { findThumbnail, removeThumbnail, saveThumbnail } from "./files";
import { checkThumbnail, MAX_THUMB_BYTES } from "./image";

type Found = { version: DeckVersion; access: DeckAccess } | Response;

export function isDeclaredTooLarge(contentLength: string | null): boolean {
  return contentLength !== null && Number(contentLength) > MAX_THUMB_BYTES;
}

export function invalidImage(): Response {
  return Response.json({ error: "invalid_image" }, { status: 400 });
}

export function getThumbnail(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
): Response {
  const found = findVersion(db, userId, deckId, number);
  if (found instanceof Response) return found;
  const thumb = findThumbnail(found.version.filePath);
  const bytes = thumb && readUnlessGone(thumb.path);
  if (!thumb || !bytes) return missingPicture(db, found.version);
  return new Response(bytes, {
    headers: {
      "content-type": `image/${thumb.type}`,
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}

// A stamp without its file (backup restore, manual delete) would show a broken picture for good.
function missingPicture(db: Db, version: DeckVersion): Response {
  if (version.thumbStamp !== null) setThumbStamp(db, version, null);
  return notFound();
}

// A Redo can remove the file between the lookup and the read.
function readUnlessGone(path: string): Buffer<ArrayBuffer> | null {
  try {
    return readFileSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function postThumbnail(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
  body: ReadableStream<Uint8Array> | null,
): Promise<Response> {
  const found = findEditableVersion(db, userId, deckId, number);
  if (found instanceof Response) return found;
  const bytes = body && (await readCapped(body, MAX_THUMB_BYTES));
  if (!bytes) return invalidImage();
  const type = checkThumbnail(bytes);
  if (!type) return invalidImage();
  const outcome = saveThumbnail(found.version.filePath, bytes, type);
  // Also on "exists": heals a stamp lost when a save stopped before the database write.
  const stamp = findThumbnail(found.version.filePath)?.stamp ?? null;
  setThumbStamp(db, found.version, stamp);
  if (outcome === "exists")
    return Response.json({ error: "exists" }, { status: 409 });
  return new Response(null, { status: 201 });
}

// Reads one byte past the cap so an oversized body is noticed without buffering all of it.
export async function readCapped(
  stream: ReadableStream<Uint8Array>,
  max: number,
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export function deleteThumbnail(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
): Response {
  const found = findEditableVersion(db, userId, deckId, number);
  if (found instanceof Response) return found;
  // Database first: a stop in between leaves a file that the next POST stamps again.
  setThumbStamp(db, found.version, null);
  removeThumbnail(found.version.filePath);
  return new Response(null, { status: 204 });
}

function findEditableVersion(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
): Found {
  const found = findVersion(db, userId, deckId, number);
  if (found instanceof Response) return found;
  if (found.access === "view")
    return Response.json({ error: "forbidden" }, { status: 403 });
  return found;
}

function findVersion(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
): Found {
  const access = deckAccess(db, deckId, userId);
  if (!access || !/^\d+$/.test(number)) return notFound();
  const version = listVersions(db, deckId).find(
    (v) => v.number === Number(number),
  );
  return version ? { version, access } : notFound();
}

function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}

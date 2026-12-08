import { readFileSync } from "node:fs";
import type { Db } from "@/db/client";
import { type DeckAccess, deckAccess, listVersions } from "@/db/decks";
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
  if (!thumb) return notFound();
  const bytes = readUnlessGone(thumb.path);
  if (!bytes) return notFound();
  return new Response(bytes, {
    headers: {
      "content-type": `image/${thumb.type}`,
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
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

export function postThumbnail(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
  bytes: Uint8Array,
): Response {
  const found = findEditableVersion(db, userId, deckId, number);
  if (found instanceof Response) return found;
  const type = checkThumbnail(bytes);
  if (!type) return invalidImage();
  if (saveThumbnail(found.version.filePath, bytes, type) === "exists")
    return Response.json({ error: "exists" }, { status: 409 });
  return new Response(null, { status: 201 });
}

export function deleteThumbnail(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
): Response {
  const found = findEditableVersion(db, userId, deckId, number);
  if (found instanceof Response) return found;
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

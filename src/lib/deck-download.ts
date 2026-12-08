import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "@/db/client";
import { deckAccess, listVersions } from "@/db/decks";
import { dataDir } from "@/lib/data-dir";
import { contentTypeFor } from "@/lib/deck-serve/content-type";

export function downloadVersion(
  db: Db,
  userId: string,
  deckId: string,
  number: string,
): Response {
  if (!deckAccess(db, deckId, userId)) return notFound();
  return sendVersion(db, deckId, number);
}

// Callers check access first: the user's share, or a public link.
export function sendVersion(db: Db, deckId: string, number: string): Response {
  if (!/^\d+$/.test(number)) return notFound();
  const version = listVersions(db, deckId).find(
    (v) => v.number === Number(number),
  );
  if (!version) return notFound();

  const bytes = readOrNull(join(dataDir(), version.filePath));
  if (!bytes) return notFound();
  return new Response(bytes, {
    headers: {
      "content-type": contentTypeFor(version.filePath),
      "content-length": String(bytes.length),
      "content-disposition": attachment(version.originalName),
    },
  });
}

function readOrNull(path: string): Buffer<ArrayBuffer> | null {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

// RFC 6266 / 5987: a plain ASCII name for old clients, the real name in filename*.
function attachment(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}

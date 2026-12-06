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
  if (!/^\d+$/.test(number) || !deckAccess(db, deckId, userId)) {
    return notFound();
  }
  const version = listVersions(db, deckId).find(
    (v) => v.number === Number(number),
  );
  if (!version) return notFound();

  const bytes = readFileSync(join(dataDir(), version.filePath));
  return new Response(bytes, {
    headers: {
      "content-type": contentTypeFor(version.filePath),
      "content-length": String(bytes.length),
      "content-disposition": attachment(version.originalName),
    },
  });
}

function attachment(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]|"/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}

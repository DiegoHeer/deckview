import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Db } from "@/db/client";
import { getVersion } from "@/db/decks";
import { dataDir } from "@/lib/data-dir";
import { verifyDeckToken } from "@/lib/deck-token";
import { contentTypeFor } from "./content-type";
import { resolveDeckFile } from "./resolve";

// The deck runs in an opaque origin: it cannot read app cookies or call the app.
export const DECK_HEADERS: Record<string, string> = {
  "content-security-policy": "sandbox allow-scripts allow-popups allow-forms",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "private, max-age=3600",
};

export function serveDeckFile(
  db: Db,
  secret: string,
  token: string,
  segments: string[],
  now?: number,
): Response {
  const versionId = verifyDeckToken(token, secret, now);
  const version = versionId ? getVersion(db, versionId) : undefined;
  if (!version) return notFound();

  const siteDir = join(dataDir(), dirname(version.filePath), "site");
  const file = resolveDeckFile(siteDir, segments);
  if (!file) return notFound();
  return send(readFileSync(file), contentTypeFor(file));
}

function send(body: BodyInit, contentType: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { ...DECK_HEADERS, "content-type": contentType },
  });
}

function notFound(): Response {
  return send("Not found", "text/plain; charset=utf-8", 404);
}

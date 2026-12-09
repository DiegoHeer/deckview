import { isUtf8 } from "node:buffer";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Db } from "@/db/client";
import { getVersion } from "@/db/decks";
import { dataDir } from "@/lib/data-dir";
import { verifyDeckToken } from "@/lib/deck-token";
import { FORMATS } from "@/lib/formats/registry";
import { contentTypeFor, isHtml } from "./content-type";
import { injectBase, injectNavScript, injectViewerStyle } from "./inject";
import { NAV_SCRIPT } from "./nav-script";
import { resolveDeckFile } from "./resolve";
import { DECK_SANDBOX } from "./sandbox";

// The deck runs in an opaque origin: it cannot read app cookies or call the app.
// Its own fonts and the capture library's reads are CORS requests from origin
// "null", so they need the open allow-origin. /d/ reads no cookie or session.
export const DECK_HEADERS: Record<string, string> = {
  "content-security-policy": `sandbox ${DECK_SANDBOX}`,
  "access-control-allow-origin": "*",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "private, max-age=3600",
};

// Only the names extractPictures writes; nothing else in the folder is served.
const SLIDE_PATH = /^slides\/\d{4}\.(jpg|png|webp|gif)$/;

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
  const path = segments.join("/");
  if (path === "__dv/nav.js") return send(NAV_SCRIPT, contentTypeFor("nav.js"));
  if (path === "__dv/capture.js")
    return send(captureLibrary(), contentTypeFor("capture.js"));

  const versionDir = join(dataDir(), dirname(version.filePath));
  const { show } = FORMATS[version.kind];
  if (show === "images") {
    return SLIDE_PATH.test(path)
      ? sendFile(join(versionDir, path))
      : notFound();
  }
  if (show === "pdf") {
    return path === "deck.pdf"
      ? sendFile(join(versionDir, "render", "deck.pdf"))
      : notFound();
  }

  const siteDir = join(versionDir, "site");
  const file = resolveDeckFile(siteDir, segments);
  if (!file) return notFound();
  const bytes = readFileSync(file);
  if (!isHtml(file)) return send(bytes, contentTypeFor(file));

  const base = `/d/${token}/`;
  // A folder's index.html is served at a URL without a trailing slash (Next
  // strips it), so its relative links need a <base> that names the folder.
  const folder =
    file === join(siteDir, ...segments)
      ? null
      : `${base}${segments.map(encodeURIComponent).join("/")}/`;
  return sendHtml(bytes, `${base}__dv/nav.js`, folder);
}

// Works on the raw bytes (latin1 maps each byte to one char), so a page in
// another charset than UTF-8 reaches the browser unchanged.
function sendHtml(bytes: Buffer, navSrc: string, base: string | null) {
  let html = bytes.toString("latin1");
  if (base) html = injectBase(html, base);
  html = injectViewerStyle(injectNavScript(html, navSrc));
  const type = isUtf8(bytes) ? "text/html; charset=utf-8" : "text/html";
  return send(Buffer.from(html, "latin1"), type);
}

// SnapDOM's browser bundle. The build does not trace it; the Dockerfile copies it.
const CAPTURE_LIBRARY = "node_modules/@zumer/snapdom/dist/snapdom.js";
let captureLibraryText: string | undefined;
function captureLibrary(): string {
  captureLibraryText ??= readFileSync(CAPTURE_LIBRARY, "utf8");
  return captureLibraryText;
}

function sendFile(path: string): Response {
  if (!existsSync(path)) return notFound();
  return send(readFileSync(path), contentTypeFor(path));
}

function send(body: BodyInit, contentType: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { ...DECK_HEADERS, "content-type": contentType },
  });
}

function notFound(): Response {
  const res = send("Not found", "text/plain; charset=utf-8", 404);
  res.headers.set("cache-control", "no-store");
  return res;
}

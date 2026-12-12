import { realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { logger } from "@/lib/log";

const log = logger("deck-serve");

// A missing file is a plain 404. Anything else, such as EACCES, is a server problem.
const NOT_THERE = new Set(["ENOENT", "ENOTDIR", "ENAMETOOLONG"]);

// Segments arrive URL-decoded, so "%2F" or "%2e%2e" show up here as "/" or "..".
function isSafeSegment(segment: string): boolean {
  return (
    segment !== "" &&
    segment !== "." &&
    segment !== ".." &&
    !/[/\\\0]/.test(segment)
  );
}

export function resolveDeckFile(
  siteDir: string,
  segments: string[],
): string | null {
  if (segments.length === 0 || !segments.every(isSafeSegment)) return null;
  try {
    const root = realpathSync(siteDir);
    let path = join(siteDir, ...segments);
    if (statSync(path).isDirectory()) path = join(path, "index.html");
    if (!statSync(path).isFile()) return null;
    return realpathSync(path).startsWith(root + sep) ? path : null;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (!NOT_THERE.has(code ?? ""))
      log.warn({ err }, "Could not read a deck file");
    return null;
  }
}

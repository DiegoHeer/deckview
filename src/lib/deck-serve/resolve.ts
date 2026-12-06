import { realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";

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
  } catch {
    return null;
  }
}

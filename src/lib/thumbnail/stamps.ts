import type { Db } from "@/db/client";
import { listUnstampedCurrentVersions, setThumbStamp } from "@/db/decks";
import { findThumbnail } from "./files";

// Copies the stamps of pictures saved before the database kept them. Runs at server start.
export function fillThumbStamps(db: Db): void {
  for (const version of listUnstampedCurrentVersions(db)) {
    const stamp = stampOrNull(version.filePath);
    if (stamp !== null) setThumbStamp(db, version, stamp);
  }
}

// One unreadable version folder must not stop the server from starting.
function stampOrNull(filePath: string): number | null {
  try {
    return findThumbnail(filePath)?.stamp ?? null;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    console.warn(`Thumbnail lookup failed for ${filePath}: ${code}`);
    return null;
  }
}

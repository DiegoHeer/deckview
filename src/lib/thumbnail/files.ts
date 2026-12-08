import { randomUUID } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { dataDir, stagingDir } from "@/lib/data-dir";
import type { ThumbType } from "./image";

const TYPES: ThumbType[] = ["webp", "png"];

type FoundThumbnail = { path: string; type: ThumbType; stamp: number };

function versionDir(filePath: string): string {
  return join(dataDir(), dirname(filePath));
}

function thumbPath(filePath: string, type: ThumbType): string {
  return join(versionDir(filePath), `thumb.${type}`);
}

export function findThumbnail(filePath: string): FoundThumbnail | null {
  for (const type of TYPES) {
    const path = thumbPath(filePath, type);
    try {
      return { path, type, stamp: Math.floor(statSync(path).mtimeMs) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return null;
}

export function saveThumbnail(
  filePath: string,
  bytes: Uint8Array,
  type: ThumbType,
): "saved" | "exists" {
  if (findThumbnail(filePath)) return "exists";
  mkdirSync(stagingDir(), { recursive: true });
  const staged = join(stagingDir(), randomUUID());
  try {
    writeFileSync(staged, bytes);
    return linkUnlessTaken(filePath, staged, type);
  } finally {
    rmSync(staged, { force: true });
  }
}

function linkUnlessTaken(
  filePath: string,
  staged: string,
  type: ThumbType,
): "saved" | "exists" {
  try {
    linkSync(staged, thumbPath(filePath, type));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return "exists";
    throw error;
  }
  // A save of the other type may have linked between our pre-check and our link.
  if (!otherTypeExists(filePath, type)) return "saved";
  rmSync(thumbPath(filePath, type), { force: true });
  return "exists";
}

function otherTypeExists(filePath: string, type: ThumbType): boolean {
  return TYPES.some(
    (other) => other !== type && existsSync(thumbPath(filePath, other)),
  );
}

export function removeThumbnail(filePath: string): void {
  for (const type of TYPES) rmSync(thumbPath(filePath, type), { force: true });
}

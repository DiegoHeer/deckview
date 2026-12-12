import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Db } from "@/db/client";
import {
  addVersion,
  createDeck,
  deckAccess,
  getDeck,
  type NewVersion,
} from "@/db/decks";
import type { Deck, DeckVersion } from "@/db/schema";
import { dataDir, stagingDir } from "@/lib/data-dir";
import { PREPARE, type PrepareContext } from "@/lib/formats/prepare";
import {
  canAddVersion,
  type DeckKind,
  kindFromName,
  originalFileName,
} from "@/lib/formats/registry";
import { logger } from "@/lib/log";
import { refusedTypeCode, UploadError, uploadErrorMessage } from "./errors";
import { MAX_UPLOAD_BYTES } from "./limits";
import { type ConvertPptx, convertPptx } from "./pptx";
import { titleFromName } from "./title";
import { zipKind } from "./zip";

const log = logger("upload");

type UploadInput = {
  userId: string;
  file: { name: string; bytes: Uint8Array };
  deckId?: string;
};

type UploadOptions = { convertPptx?: ConvertPptx };

export async function storeUpload(
  db: Db,
  input: UploadInput,
  options: UploadOptions = {},
): Promise<{ deck: Deck; version: DeckVersion }> {
  const { userId, file, deckId } = input;
  const named = nameKind(file);
  // Access first: a stranger gets "not found", never a remark about the zip.
  if (deckId) reachableDeck(db, deckId, userId);
  const kind = named === "zip" ? await zipKind(file.bytes) : named;
  if (deckId) checkTarget(db, deckId, userId, kind);

  const staging = join(stagingDir(), randomUUID());
  try {
    const ctx = { convertPptx: options.convertPptx ?? convertPptx };
    await buildVersion(staging, kind, file.bytes, ctx);
    const version: NewVersion = {
      originalName: file.name,
      kind,
      sizeBytes: file.bytes.length,
      sha256: createHash("sha256").update(file.bytes).digest("hex"),
    };
    const commit = (versionDir: string) => moveInto(staging, versionDir);
    if (!deckId) {
      const deck = { ownerId: userId, title: titleFromName(file.name), kind };
      return createDeck(db, { ...deck, version }, commit);
    }
    // Access can change while the version is built. No await from here on,
    // so the check and the insert run as one step.
    checkTarget(db, deckId, userId, kind);
    const added = addVersion(db, deckId, userId, version, commit);
    return { deck: checkTarget(db, deckId, userId, kind), version: added };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

// A .zip is a website or a set of pictures; zipKind tells them apart.
function nameKind(file: UploadInput["file"]): DeckKind {
  const kind = kindFromName(file.name);
  if (!kind) throw new UploadError(refusedTypeCode(file.name));
  if (file.bytes.length > MAX_UPLOAD_BYTES) throw new UploadError("too_large");
  return kind;
}

export function removeDeckFiles(deckId: string): void {
  try {
    rmSync(join(dataDir(), "decks", deckId), { recursive: true, force: true });
  } catch (error) {
    log.error({ err: error, deckId }, "Could not remove the files of a deck");
  }
}

export function clearStaging(): void {
  rmSync(stagingDir(), { recursive: true, force: true });
}

function reachableDeck(db: Db, deckId: string, userId: string): Deck {
  const access = deckAccess(db, deckId, userId);
  const deck = getDeck(db, deckId);
  if (!deck || (access !== "owner" && access !== "upload")) {
    throw new UploadError("not_found");
  }
  return deck;
}

function checkTarget(
  db: Db,
  deckId: string,
  userId: string,
  kind: DeckKind,
): Deck {
  const deck = reachableDeck(db, deckId, userId);
  if (!canAddVersion(deck.kind, kind)) {
    throw new UploadError("wrong_kind", {
      message: uploadErrorMessage("wrong_kind", deck.kind),
    });
  }
  return deck;
}

async function buildVersion(
  dir: string,
  kind: DeckKind,
  bytes: Uint8Array,
  ctx: PrepareContext,
): Promise<void> {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, originalFileName(kind)), bytes);
  await PREPARE[kind](dir, bytes, ctx);
}

// A folder can be left at the target by a crash before its row was written.
function moveInto(staging: string, versionDir: string): void {
  const target = join(dataDir(), versionDir);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(dirname(target), { recursive: true });
  renameSync(staging, target);
}

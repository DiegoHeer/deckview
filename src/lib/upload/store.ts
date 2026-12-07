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
import {
  canAddVersion,
  type DeckKind,
  kindFromName,
} from "@/lib/formats/registry";
import { UploadError, uploadErrorMessage } from "./errors";
import { MAX_UPLOAD_BYTES } from "./limits";
import { type ConvertPptx, convertPptx, sanitizePptx } from "./pptx";
import { titleFromName } from "./title";
import { extractZip } from "./zip";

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
  const kind = kindFromName(file.name);
  if (!kind) throw new UploadError("unsupported_type");
  if (file.bytes.length > MAX_UPLOAD_BYTES) throw new UploadError("too_large");
  if (deckId) checkTarget(db, deckId, userId, kind);

  const staging = join(stagingDir(), randomUUID());
  try {
    const convert = options.convertPptx ?? convertPptx;
    await buildVersion(staging, kind, file.bytes, convert);
    const version: NewVersion = {
      originalName: file.name,
      ext: kind,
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

export function removeDeckFiles(deckId: string): void {
  try {
    rmSync(join(dataDir(), "decks", deckId), { recursive: true, force: true });
  } catch (error) {
    console.error(`Could not remove the files of deck ${deckId}`, error);
  }
}

export function clearStaging(): void {
  rmSync(stagingDir(), { recursive: true, force: true });
}

function checkTarget(
  db: Db,
  deckId: string,
  userId: string,
  kind: DeckKind,
): Deck {
  const access = deckAccess(db, deckId, userId);
  const deck = getDeck(db, deckId);
  if (!deck || (access !== "owner" && access !== "upload")) {
    throw new UploadError("not_found");
  }
  if (!canAddVersion(deck.kind, kind)) {
    throw new UploadError(
      "wrong_kind",
      uploadErrorMessage("wrong_kind", deck.kind),
    );
  }
  return deck;
}

async function buildVersion(
  dir: string,
  kind: DeckKind,
  bytes: Uint8Array,
  convert: ConvertPptx,
): Promise<void> {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `original.${kind}`), bytes);
  if (kind === "html") {
    mkdirSync(join(dir, "site"));
    writeFileSync(join(dir, "site", "index.html"), bytes);
  } else if (kind === "zip") {
    await extractZip(bytes, join(dir, "site"));
  } else {
    await renderPptx(join(dir, "render"), bytes, convert);
  }
}

async function renderPptx(
  dir: string,
  bytes: Uint8Array,
  convert: ConvertPptx,
): Promise<void> {
  mkdirSync(dir);
  const source = join(dir, "source.pptx");
  writeFileSync(source, sanitizePptx(bytes));
  try {
    await convert(source, join(dir, "deck.pdf"));
  } finally {
    rmSync(source, { force: true });
  }
}

// A folder can be left at the target by a crash before its row was written.
function moveInto(staging: string, versionDir: string): void {
  const target = join(dataDir(), versionDir);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(dirname(target), { recursive: true });
  renameSync(staging, target);
}

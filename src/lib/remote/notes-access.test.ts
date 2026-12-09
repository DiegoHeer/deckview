import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import {
  createLink,
  renameLink,
  revokeLink,
  setLinkOptions,
  setLinkPassword,
} from "@/db/links";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { gateStamp } from "@/lib/link-gate";
import { storeUpload } from "@/lib/upload/store";
import { notesAccess } from "./notes-access";

const NOW = Date.UTC(2026, 11, 9);
let db: Db;
let deckId: string;
let linkId: string;
let grant: { linkId: string; gate: string };

async function upload(id?: string) {
  const file = { name: "Pitch.html", bytes: Buffer.from("<p>x</p>") };
  return storeUpload(
    db,
    { userId: "owner", file, deckId: id },
    {
      convertPptx: async () => {},
    },
  );
}

beforeEach(async () => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-notes-")));
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  deckId = (await upload()).deck.id;
  await upload(deckId);
  const link = createLink(db, deckId);
  linkId = link.id;
  grant = { linkId, gate: gateStamp(link) };
});

describe("notesAccess for a link room", () => {
  it("allows the current version on an active link", () => {
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("allowed");
  });

  it("hides an old version when old versions are off", () => {
    expect(notesAccess(db, deckId, grant, 1, NOW)).toBe("hidden");
  });

  it("allows an old version when old versions are on", () => {
    setLinkOptions(db, linkId, { allowOldVersions: true });
    expect(notesAccess(db, deckId, grant, 1, NOW)).toBe("allowed");
  });

  it("revokes when the link is revoked", () => {
    revokeLink(db, linkId);
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("revoked");
  });

  it("revokes when the link has expired", () => {
    setLinkOptions(db, linkId, { expiresAt: new Date(NOW - 1) });
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("revoked");
  });

  it("keeps a room open after the link is renamed", () => {
    renameLink(db, linkId, "new-name");
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("allowed");
  });

  it("revokes a link grant used for another deck", () => {
    expect(notesAccess(db, "other-deck", grant, 1, NOW)).toBe("revoked");
  });

  it("revokes an unknown link", () => {
    expect(notesAccess(db, deckId, { ...grant, linkId: "gone" }, 2, NOW)).toBe(
      "revoked",
    );
  });

  it("revokes when the link gets a password", () => {
    setLinkPassword(db, linkId, "scrypt$a$b");
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("revoked");
  });

  it("revokes when the link starts to ask for a verified email", () => {
    setLinkOptions(db, linkId, { requireEmail: true, verifyEmail: true });
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("revoked");
  });

  it("keeps the room when only other options change", () => {
    setLinkOptions(db, linkId, { allowDownload: true, allowComments: true });
    expect(notesAccess(db, deckId, grant, 2, NOW)).toBe("allowed");
  });
});

describe("notesAccess for a user room", () => {
  it("allows any version to a user with access", () => {
    expect(notesAccess(db, deckId, { userId: "owner" }, 1, NOW)).toBe(
      "allowed",
    );
  });

  it("revokes a user room when the share is removed", () => {
    expect(notesAccess(db, deckId, { userId: "stranger" }, 2, NOW)).toBe(
      "revoked",
    );
  });
});

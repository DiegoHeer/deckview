import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { listVersions } from "@/db/decks";
import { deckShare, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { verifyDeckToken } from "@/lib/deck-token";
import { storeUpload } from "@/lib/upload/store";
import { loadViewer } from "./load";

const secret = "s".repeat(32);
let db: Db;
let deckId: string;

function addUser(id: string, role: "admin" | "member" = "member") {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com`, role })
    .run();
}

async function upload(name: string, id?: string) {
  const bytes = Buffer.from("<p>x</p>");
  return storeUpload(db, {
    userId: "owner",
    file: { name, bytes },
    deckId: id,
  });
}

beforeEach(async () => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-load-")));
  db = createTestDb();
  for (const id of ["owner", "up", "viewer", "stranger"]) addUser(id);
  addUser("boss", "admin");
  deckId = (await upload("Pitch.html")).deck.id;
  await upload("Pitch.html", deckId);
  db.insert(deckShare)
    .values([
      { deckId, userId: "up", access: "upload" },
      { deckId, userId: "viewer", access: "view" },
    ])
    .run();
});

describe("loadViewer", () => {
  it("opens for the owner and both kinds of share", () => {
    expect(loadViewer(db, secret, deckId, "owner", undefined)?.access).toBe(
      "owner",
    );
    expect(loadViewer(db, secret, deckId, "up", undefined)?.access).toBe(
      "upload",
    );
    expect(loadViewer(db, secret, deckId, "viewer", undefined)?.access).toBe(
      "view",
    );
  });

  it("is null for a stranger, the admin and a missing deck", () => {
    expect(loadViewer(db, secret, deckId, "stranger", undefined)).toBeNull();
    expect(loadViewer(db, secret, deckId, "boss", undefined)).toBeNull();
    expect(loadViewer(db, secret, "missing", "owner", undefined)).toBeNull();
  });

  it("shows the requested version, else the current one", () => {
    const shown = (requested?: string) =>
      loadViewer(db, secret, deckId, "owner", requested)?.shown;
    expect(shown("1")).toBe(1);
    for (const requested of ["9", "x", "1.0", undefined]) {
      expect(shown(requested)).toBe(2);
    }
    const data = loadViewer(db, secret, deckId, "owner", "1");
    expect(data?.current).toBe(2);
    expect(data?.versions.map((v) => v.number)).toEqual([2, 1]);
    expect(data?.title).toBe("Pitch");
    expect(data?.ownerName).toBe("owner");
  });

  it("gives an iframe src with a token for the shown version", () => {
    const data = loadViewer(db, secret, deckId, "owner", "1");
    const match = data?.src?.match(/^\/d\/([^/]+)\/index\.html$/);
    expect(match).toBeTruthy();
    const v1 = listVersions(db, deckId).find((v) => v.number === 1);
    expect(verifyDeckToken(match?.[1] ?? "", secret)).toBe(v1?.id);
  });

  it("has no src for a pptx deck", async () => {
    const { deck } = await upload("Slides.pptx");
    const data = loadViewer(db, secret, deck.id, "owner", undefined);
    expect(data?.kind).toBe("pptx");
    expect(data?.src).toBeNull();
  });
});

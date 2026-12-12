import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import {
  addVersion,
  createDeck,
  listWorkspace,
  setThumbStamp,
} from "@/db/decks";
import { deckVersion, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { logger } from "@/lib/log";
import { findThumbnail, saveThumbnail } from "./files";
import { fillThumbStamps } from "./stamps";

vi.mock("./files", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./files")>();
  return { ...actual, findThumbnail: vi.fn(actual.findThumbnail) };
});

let db: Db;

beforeEach(() => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-stamps-")));
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "owner", email: "owner@example.com" })
    .run();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(findThumbnail).mockReset();
});

function newDeck(title: string) {
  const { version } = createDeck(db, {
    ownerId: "owner",
    title,
    kind: "html",
    version: {
      originalName: "pitch.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "sha",
    },
  });
  return version;
}

function savePicture(filePath: string) {
  mkdirSync(join(process.env.DATA_DIR as string, dirname(filePath)), {
    recursive: true,
  });
  saveThumbnail(filePath, Buffer.from("png"), "png");
}

const stampsByTitle = () =>
  Object.fromEntries(
    listWorkspace(db, "owner").mine.map((d) => [d.title, d.thumbStamp]),
  );

describe("fillThumbStamps", () => {
  it("stamps versions with a picture on disk and leaves the rest null", () => {
    savePicture(newDeck("With").filePath);
    newDeck("Without");

    fillThumbStamps(db);

    expect(stampsByTitle()).toEqual({
      With: expect.any(Number),
      Without: null,
    });
  });

  it("keeps a stamp that is already set", () => {
    const version = newDeck("Set");
    savePicture(version.filePath);
    setThumbStamp(db, version, 5);

    fillThumbStamps(db);

    expect(stampsByTitle().Set).toBe(5);
  });

  it("only checks the newest version of each deck", () => {
    const v1 = newDeck("Deck");
    savePicture(v1.filePath);
    addVersion(db, v1.deckId, "owner", {
      originalName: "pitch.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "sha-2",
    });

    fillThumbStamps(db);

    const stamps = db
      .select({ stamp: deckVersion.thumbStamp })
      .from(deckVersion)
      .orderBy(deckVersion.number)
      .all()
      .map((row) => row.stamp);
    expect(stamps).toEqual([null, null]);
  });

  it("skips a folder that cannot be read, others still stamped", () => {
    const warn = vi.spyOn(logger("thumbnail"), "warn");
    const broken = newDeck("Broken");
    const fine = newDeck("Fine");
    savePicture(broken.filePath);
    savePicture(fine.filePath);
    const real = vi.mocked(findThumbnail).getMockImplementation();
    vi.mocked(findThumbnail).mockImplementation((path) => {
      if (path === broken.filePath)
        throw Object.assign(new Error("denied"), { code: "EACCES" });
      return real ? real(path) : null;
    });

    fillThumbStamps(db);

    expect(stampsByTitle()).toEqual({
      Broken: null,
      Fine: expect.any(Number),
    });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

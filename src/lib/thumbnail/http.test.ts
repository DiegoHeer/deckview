import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { restoreVersion } from "@/db/decks";
import { deckShare, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { storeUpload } from "@/lib/upload/store";
import {
  deleteThumbnail,
  getThumbnail,
  isDeclaredTooLarge,
  postThumbnail,
} from "./http";
import { MAX_THUMB_BYTES } from "./image";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

let db: Db;
let deckId: string;

const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52, 0, 0, 0x02, 0x80, 0, 0, 0x01, 0x68,
]);
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);

beforeEach(async () => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-thumb-")));
  db = createTestDb();
  for (const id of ["owner", "up", "viewer", "stranger"])
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.com` })
      .run();
  const { deck } = await storeUpload(db, {
    userId: "owner",
    file: { name: "pitch.html", bytes: Buffer.from("<h1>Pitch</h1>") },
  });
  deckId = deck.id;
  db.insert(deckShare)
    .values([
      { deckId, userId: "up", access: "upload" },
      { deckId, userId: "viewer", access: "view" },
    ])
    .run();
});

describe("thumbnail http", () => {
  it("owner saves a picture that viewers can read", async () => {
    expect(postThumbnail(db, "owner", deckId, "1", png).status).toBe(201);
    const res = getThumbnail(db, "viewer", deckId, "1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe(
      "private, max-age=31536000, immutable",
    );
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png);
  });

  it("upload access may save and delete", () => {
    expect(postThumbnail(db, "up", deckId, "1", png).status).toBe(201);
    expect(deleteThumbnail(db, "up", deckId, "1").status).toBe(204);
  });

  it("view access may not", async () => {
    const post = postThumbnail(db, "viewer", deckId, "1", png);
    const del = deleteThumbnail(db, "viewer", deckId, "1");
    expect([post.status, del.status]).toEqual([403, 403]);
    expect(await post.json()).toEqual({ error: "forbidden" });
  });

  it("a stranger gets 404", () => {
    const statuses = [
      getThumbnail(db, "stranger", deckId, "1"),
      postThumbnail(db, "stranger", deckId, "1", png),
      deleteThumbnail(db, "stranger", deckId, "1"),
    ].map((r) => r.status);
    expect(statuses).toEqual([404, 404, 404]);
  });

  it("a second POST gets 409", async () => {
    postThumbnail(db, "owner", deckId, "1", png);
    const res = postThumbnail(db, "owner", deckId, "1", png);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "exists" });
  });

  it("a bad image gets 400", async () => {
    const res = postThumbnail(db, "owner", deckId, "1", jpeg);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_image" });
  });

  it("GET without a picture gets 404", () => {
    expect(getThumbnail(db, "owner", deckId, "1").status).toBe(404);
  });

  it("GET is 404 when the file vanishes before the read", async () => {
    postThumbnail(db, "owner", deckId, "1", png);
    vi.mocked(readFileSync).mockImplementationOnce(() => {
      throw Object.assign(new Error("gone"), { code: "ENOENT" });
    });
    expect(getThumbnail(db, "owner", deckId, "1").status).toBe(404);
  });

  it("GET rethrows other read errors", () => {
    postThumbnail(db, "owner", deckId, "1", png);
    vi.mocked(readFileSync).mockImplementationOnce(() => {
      throw Object.assign(new Error("denied"), { code: "EACCES" });
    });
    expect(() => getThumbnail(db, "owner", deckId, "1")).toThrow("denied");
  });

  it("delete then post works again", () => {
    postThumbnail(db, "owner", deckId, "1", png);
    expect(deleteThumbnail(db, "owner", deckId, "1").status).toBe(204);
    expect(postThumbnail(db, "owner", deckId, "1", png).status).toBe(201);
  });

  it("delete without a picture is 204", () => {
    expect(deleteThumbnail(db, "owner", deckId, "1").status).toBe(204);
  });

  it("unknown version number gets 404", () => {
    for (const n of ["9", "x"])
      expect(getThumbnail(db, "owner", deckId, n).status).toBe(404);
  });

  it("a restored version shares the picture", () => {
    restoreVersion(db, deckId, 1, "owner");
    postThumbnail(db, "owner", deckId, "1", png);
    expect(getThumbnail(db, "owner", deckId, "2").status).toBe(200);
  });
});

describe("isDeclaredTooLarge", () => {
  it("only flags a declared length above the limit", () => {
    expect(isDeclaredTooLarge(null)).toBe(false);
    expect(isDeclaredTooLarge(String(MAX_THUMB_BYTES))).toBe(false);
    expect(isDeclaredTooLarge(String(MAX_THUMB_BYTES + 1))).toBe(true);
  });
});

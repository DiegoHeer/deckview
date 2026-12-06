import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { deckShare, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { downloadVersion } from "./deck-download";
import { storeUpload } from "./upload/store";

let db: Db;
let deckId: string;
const bytes = Buffer.from("<h1>Pitch</h1>");

function addUser(id: string) {
  db.insert(user)
    .values({ id, name: id, email: `${id}@example.com` })
    .run();
}

beforeEach(async () => {
  vi.stubEnv("DATA_DIR", mkdtempSync(join(tmpdir(), "deckview-download-")));
  db = createTestDb();
  for (const id of ["owner", "up", "viewer", "stranger"]) addUser(id);
  const { deck } = await storeUpload(db, {
    userId: "owner",
    file: { name: "KVE pitch é.html", bytes },
  });
  deckId = deck.id;
  db.insert(deckShare)
    .values([
      { deckId, userId: "up", access: "upload" },
      { deckId, userId: "viewer", access: "view" },
    ])
    .run();
});

describe("downloadVersion", () => {
  it("sends the original file to everyone with access", async () => {
    for (const userId of ["owner", "up", "viewer"]) {
      const res = downloadVersion(db, userId, deckId, "1");
      expect(res.status).toBe(200);
      expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
      expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(res.headers.get("content-length")).toBe(String(bytes.length));
    }
  });

  it("names the file, with an ASCII fallback", () => {
    const disposition = downloadVersion(db, "owner", deckId, "1").headers.get(
      "content-disposition",
    );
    expect(disposition).toBe(
      `attachment; filename="KVE pitch _.html"; filename*=UTF-8''KVE%20pitch%20%C3%A9.html`,
    );
  });

  it("answers 404 without access or for a bad version", async () => {
    const responses = [
      downloadVersion(db, "stranger", deckId, "1"),
      downloadVersion(db, "owner", "missing", "1"),
      ...["abc", "0", "9", "1.5", "-1"].map((n) =>
        downloadVersion(db, "owner", deckId, n),
      ),
    ];
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
  });
});

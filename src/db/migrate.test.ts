import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { openDb } from "./client";
import { migrateDb, migrationsFolder } from "./migrate";
import { user } from "./schema";

describe("migrateDb", () => {
  it("keeps rows when it runs twice", () => {
    const file = join(mkdtempSync(join(tmpdir(), "dv-")), "app.db");
    const first = openDb(file);
    migrateDb(first);
    first
      .insert(user)
      .values({
        id: "u",
        name: "u",
        email: "u@example.com",
        emailVerified: true,
      })
      .run();
    first.$client.close();

    const second = openDb(file);
    expect(() => migrateDb(second)).not.toThrow();
    expect(second.select().from(user).all()).toHaveLength(1);
    second.$client.close();
  });
});

describe("version kind migration", () => {
  it("fills the kind of existing versions from their file", () => {
    const dir = mkdtempSync(join(tmpdir(), "dv-"));
    const firstOnly = join(dir, "drizzle");
    cpSync(migrationsFolder(), firstOnly, { recursive: true });
    const journalPath = join(firstOnly, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8"));
    journal.entries = journal.entries.slice(0, 1);
    writeFileSync(journalPath, JSON.stringify(journal));

    const db = openDb(join(dir, "app.db"));
    migrate(db, { migrationsFolder: firstOnly });
    const sql = db.$client;
    try {
      sql.exec(`
      INSERT INTO user (id, name, email, email_verified, created_at, updated_at)
        VALUES ('u', 'u', 'u@example.com', 1, 0, 0);
      INSERT INTO deck (id, owner_id, title, kind, created_at, updated_at)
        VALUES ('d', 'u', 'd', 'pptx', 0, 0);
      INSERT INTO deck_version (id, deck_id, number, file_path, original_name, size_bytes, sha256, created_at)
        VALUES ('v1', 'd', 1, 'decks/d/v1/original.html', 'a.htm', 1, 'x', 0),
               ('v2', 'd', 2, 'decks/d/v2/original.zip', 'a.zip', 1, 'x', 0),
               ('v3', 'd', 3, 'decks/d/v3/original.pptx', 'a.pptx', 1, 'x', 0),
               ('v4', 'd', 4, 'decks/d/v4/odd', 'a.bin', 1, 'x', 0);
    `);

      migrateDb(db);

      const kinds = sql
        .prepare("SELECT kind FROM deck_version ORDER BY number")
        .pluck()
        .all();
      // A path that names no known kind keeps the default.
      expect(kinds).toEqual(["html", "zip", "pptx", "html"]);
    } finally {
      sql.close();
    }
  });
});

import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb, openDb } from "./client";

afterEach(() => {
  closeDb();
  vi.unstubAllEnvs();
});

describe("openDb", () => {
  it("enables foreign keys", () => {
    const db = openDb(":memory:");
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
    db.$client.close();
  });

  it("uses WAL on a file", () => {
    const file = join(mkdtempSync(join(tmpdir(), "dv-")), "app.db");
    const db = openDb(file);
    expect(db.$client.pragma("journal_mode", { simple: true })).toBe("wal");
    db.$client.close();
  });
});

describe("getDb", () => {
  it("creates DATA_DIR and app.db", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "dv-")), "nested", "data");
    vi.stubEnv("DATA_DIR", dir);
    getDb();
    expect(existsSync(join(dir, "app.db"))).toBe(true);
  });
});

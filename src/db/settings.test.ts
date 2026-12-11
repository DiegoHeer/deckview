import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./client";
import { appSetting } from "./schema";
import { readSettings, writeSetting } from "./settings";
import { createTestDb } from "./test-db";

let db: Db;

beforeEach(() => {
  db = createTestDb();
});

describe("app settings", () => {
  it("reads nothing from an empty table", () => {
    expect(readSettings(db, ["a"]).size).toBe(0);
  });

  it("reads back a written value", () => {
    writeSetting(db, "mail.share", "false");
    expect(readSettings(db, ["mail.share"]).get("mail.share")).toBe("false");
  });

  it("overwrites a value", () => {
    writeSetting(db, "mail.share", "false");
    writeSetting(db, "mail.share", "true");
    expect(readSettings(db, ["mail.share"]).get("mail.share")).toBe("true");
    expect(db.select().from(appSetting).all()).toHaveLength(1);
  });

  it("reads only the asked keys", () => {
    writeSetting(db, "a", "1");
    writeSetting(db, "b", "2");
    expect([...readSettings(db, ["a"])]).toEqual([["a", "1"]]);
  });
});

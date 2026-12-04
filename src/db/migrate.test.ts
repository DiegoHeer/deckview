import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "./client";
import { migrateDb } from "./migrate";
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

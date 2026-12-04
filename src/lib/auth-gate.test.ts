import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import {
  activateInvited,
  firstUserFields,
  isUserTableEmpty,
} from "./auth-gate";

function addUser(
  db: ReturnType<typeof createTestDb>,
  email: string,
  status: "invited" | "active",
) {
  return db.insert(user).values({ name: "", email, status }).returning().get();
}

describe("isUserTableEmpty", () => {
  it("is true on a fresh database and false after one user", () => {
    const db = createTestDb();
    expect(isUserTableEmpty(db)).toBe(true);
    addUser(db, "a@example.com", "active");
    expect(isUserTableEmpty(db)).toBe(false);
  });
});

describe("activateInvited", () => {
  it("turns an invited user active", () => {
    const db = createTestDb();
    const u = addUser(db, "a@example.com", "invited");
    activateInvited(db, u.id);
    expect(db.select().from(user).where(eq(user.id, u.id)).get()?.status).toBe(
      "active",
    );
  });

  it("leaves an active user active and ignores unknown ids", () => {
    const db = createTestDb();
    const u = addUser(db, "a@example.com", "active");
    activateInvited(db, u.id);
    activateInvited(db, "no-such-id");
    expect(
      db
        .select()
        .from(user)
        .all()
        .map((r) => r.status),
    ).toEqual(["active"]);
  });
});

describe("firstUserFields", () => {
  it("makes the first user an active admin", () => {
    expect(firstUserFields()).toEqual({ role: "admin", status: "active" });
  });
});

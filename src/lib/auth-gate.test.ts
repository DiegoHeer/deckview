import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import {
  activateInvited,
  createFirstAdminClaim,
  createUserInfoGate,
  firstUserFields,
  isUserTableEmpty,
  safeNextPath,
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

describe("createUserInfoGate", () => {
  const notInvited = {
    error: "not_invited",
    errorDescription: "This email has not been invited",
  };
  const notVerified = {
    error: "email_not_verified",
    errorDescription: "The sign-in provider has not verified this email",
  };
  const check = (action: string, emailVerified: boolean) => ({
    user: { email: "a@example.com", emailVerified },
    source: { action },
  });

  it("lets the first user in and refuses a new user after that", () => {
    const db = createTestDb();
    const gate = createUserInfoGate(db, { requireVerifiedEmail: false });
    expect(gate(check("create-user", false))).toBeUndefined();
    addUser(db, "a@example.com", "active");
    expect(gate(check("create-user", true))).toEqual(notInvited);
  });

  it("ignores email_verified while the setting is off", () => {
    const gate = createUserInfoGate(createTestDb(), {
      requireVerifiedEmail: false,
    });
    expect(gate(check("link-account", false))).toBeUndefined();
    expect(gate(check("sign-in", false))).toBeUndefined();
  });

  it.each(["create-user", "link-account", "sign-in"])(
    "refuses an unverified email on %s while the setting is on",
    (action) => {
      const gate = createUserInfoGate(createTestDb(), {
        requireVerifiedEmail: true,
      });
      expect(gate(check(action, false))).toEqual(notVerified);
    },
  );

  it("lets a verified email link and sign in while the setting is on", () => {
    const db = createTestDb();
    addUser(db, "a@example.com", "invited");
    const gate = createUserInfoGate(db, { requireVerifiedEmail: true });
    expect(gate(check("link-account", true))).toBeUndefined();
    expect(gate(check("sign-in", true))).toBeUndefined();
  });
});

describe("firstUserFields", () => {
  it("makes the first user an active admin", () => {
    expect(firstUserFields()).toEqual({ role: "admin", status: "active" });
  });
});

describe("createFirstAdminClaim", () => {
  it("lets exactly one caller claim admin on an empty database", () => {
    const claim = createFirstAdminClaim(createTestDb());
    expect(claim()).toBe(true);
    expect(claim()).toBe(false);
  });

  it("refuses once any user exists", () => {
    const db = createTestDb();
    addUser(db, "a@example.com", "active");
    expect(createFirstAdminClaim(db)()).toBe(false);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/users", "/users"],
    ["/users?tab=invited", "/users?tab=invited"],
    ["/settings/users", "/settings/users"],
    ["/decks/abc?comment=x y", "/decks/abc?comment=x y"],
  ])("keeps the same-site path %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    undefined,
    "",
    "users",
    "//evil.example.com",
    "/\\evil.example.com",
    "https://evil.example.com/",
    "/sign-in",
    "/\t/evil.example.com",
    "/\n/evil.example.com",
    "/\r/evil.example.com",
    "/\x00x",
    "/\x7fx",
    "/a\\b",
  ])("falls back to / for %j", (input) => {
    expect(safeNextPath(input)).toBe("/");
  });
});

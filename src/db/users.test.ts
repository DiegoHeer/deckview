import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { normaliseEmail } from "@/lib/email";
import type { Db } from "./client";
import { createDeck } from "./decks";
import { deck, session, user } from "./schema";
import { createTestDb } from "./test-db";
import {
  inviteAndShare,
  inviteMany,
  inviteUser,
  listUsers,
  removeUser,
  setRole,
  UserError,
} from "./users";

function addUser(
  db: Db,
  email: string,
  role: "admin" | "member" = "member",
  name = "",
) {
  return db
    .insert(user)
    .values({ name, email, role, status: "active" })
    .returning()
    .get();
}

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof UserError) return e.code;
    throw e;
  }
  return undefined;
}

describe("normaliseEmail", () => {
  it("trims and lowercases", () => {
    expect(normaliseEmail(" Lisa@Example.com ")).toBe("lisa@example.com");
  });

  it.each(["lisa", "", "a@b", "a b@c.io", "@c.io"])("rejects %j", (input) => {
    expect(normaliseEmail(input)).toBeNull();
  });
});

describe("inviteUser", () => {
  it("adds an invited member that Better Auth can link", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const person = inviteUser(db, {
      email: " Lisa@Example.com ",
      invitedBy: admin.id,
    });
    expect(person).toMatchObject({
      email: "lisa@example.com",
      role: "member",
      status: "invited",
    });
    const row = db.select().from(user).where(eq(user.id, person.id)).get();
    expect(row?.emailVerified).toBe(true);
    expect(row?.invitedBy).toBe(admin.id);
  });

  it("refuses an email that is already in DeckView", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    inviteUser(db, { email: "lisa@example.com", invitedBy: admin.id });
    expect(
      codeOf(() =>
        inviteUser(db, { email: "LISA@example.com", invitedBy: admin.id }),
      ),
    ).toBe("already_exists");
  });

  it("refuses a bad email", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    expect(
      codeOf(() => inviteUser(db, { email: "lisa", invitedBy: admin.id })),
    ).toBe("invalid_email");
  });
});

describe("inviteMany", () => {
  it("skips repeats and users already in DeckView", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const invited = inviteMany(
      db,
      ["a@x.io", "B@x.io", "a@x.io", "admin@x.io"],
      admin.id,
    );
    expect(invited.map((u) => u.email)).toEqual(["a@x.io", "b@x.io"]);
  });

  it("inserts nothing when one email is bad", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    expect(codeOf(() => inviteMany(db, ["ok@x.io", "bad"], admin.id))).toBe(
      "invalid_email",
    );
    expect(db.select().from(user).all()).toHaveLength(1);
  });
});

describe("setRole", () => {
  it("promotes a member", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const member = addUser(db, "m@x.io");
    setRole(db, admin.id, member.id, "admin");
    expect(
      db.select().from(user).where(eq(user.id, member.id)).get()?.role,
    ).toBe("admin");
  });

  it("refuses to change your own role", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    expect(codeOf(() => setRole(db, admin.id, admin.id, "member"))).toBe(
      "self",
    );
  });

  it("refuses to demote the last admin", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const member = addUser(db, "m@x.io");
    expect(codeOf(() => setRole(db, member.id, admin.id, "member"))).toBe(
      "last_admin",
    );
  });
});

describe("removeUser", () => {
  it("deletes the user and their sessions, and orphans their decks", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const member = addUser(db, "m@x.io");
    db.insert(session)
      .values({
        token: "t",
        userId: member.id,
        expiresAt: new Date(Date.now() + 60_000),
      })
      .run();
    const d = db
      .insert(deck)
      .values({ ownerId: member.id, title: "Pitch", kind: "html" })
      .returning()
      .get();

    removeUser(db, admin.id, member.id);

    expect(db.select().from(user).where(eq(user.id, member.id)).get()).toBe(
      undefined,
    );
    expect(db.select().from(session).all()).toHaveLength(0);
    expect(db.select().from(deck).where(eq(deck.id, d.id)).get()?.ownerId).toBe(
      null,
    );
  });

  it("refuses to remove yourself", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    expect(codeOf(() => removeUser(db, admin.id, admin.id))).toBe("self");
  });

  it("refuses to remove the last admin", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const member = addUser(db, "m@x.io");
    expect(codeOf(() => removeUser(db, member.id, admin.id))).toBe(
      "last_admin",
    );
  });
});

describe("a user who is no longer there", () => {
  it("cannot get a new role or be removed", () => {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    expect(codeOf(() => setRole(db, admin.id, "gone", "admin"))).toBe(
      "not_found",
    );
    expect(codeOf(() => removeUser(db, admin.id, "gone"))).toBe("not_found");
  });
});

describe("listUsers", () => {
  it("lists admins first, then by name or email", () => {
    const db = createTestDb();
    addUser(db, "zed@x.io", "member", "Zed");
    addUser(db, "anna@x.io", "member", "Anna");
    addUser(db, "boss@x.io", "admin", "Boss");
    expect(listUsers(db).map((u) => u.email)).toEqual([
      "boss@x.io",
      "anna@x.io",
      "zed@x.io",
    ]);
  });
});

describe("inviteAndShare", () => {
  function setup() {
    const db = createTestDb();
    const admin = addUser(db, "admin@x.io", "admin");
    const deckId = createDeck(db, {
      ownerId: admin.id,
      title: "Pitch",
      kind: "html",
      version: {
        originalName: "pitch.html",
        kind: "html",
        sizeBytes: 1,
        sha256: "x",
      },
    }).deck.id;
    return { db, admin, deckId };
  }

  it("invites a new email and shares the deck with it", () => {
    const { db, admin, deckId } = setup();

    const shared = inviteAndShare(db, {
      email: " New@Example.com ",
      invitedBy: admin.id,
      deckId,
      access: "view",
    });

    const added = db
      .select()
      .from(user)
      .where(eq(user.email, "new@example.com"))
      .get();
    expect(added?.status).toBe("invited");
    expect(added?.emailVerified).toBe(true);
    expect(shared).toEqual({
      person: {
        userId: added?.id,
        name: "",
        email: "new@example.com",
        access: "view",
      },
      invited: true,
      isNewShare: true,
    });
  });

  it("shares with the user who already has the email", () => {
    const { db, admin, deckId } = setup();
    const known = addUser(db, "known@x.io");
    const before = db.select().from(user).all().length;

    const shared = inviteAndShare(db, {
      email: "KNOWN@x.io",
      invitedBy: admin.id,
      deckId,
      access: "upload",
    });

    expect(shared.person.userId).toBe(known.id);
    expect(shared.person.access).toBe("upload");
    expect(shared.invited).toBe(false);
    expect(shared.isNewShare).toBe(true);
    expect(db.select().from(user).all().length).toBe(before);
  });

  it("reports an existing share as not new", () => {
    const { db, admin, deckId } = setup();
    addUser(db, "known@x.io");
    const input = { email: "known@x.io", invitedBy: admin.id, deckId };

    inviteAndShare(db, { ...input, access: "view" });
    const again = inviteAndShare(db, { ...input, access: "upload" });

    expect(again.isNewShare).toBe(false);
    expect(again.invited).toBe(false);
    expect(again.person.access).toBe("upload");
  });

  it("refuses a bad email and adds nothing", () => {
    const { db, admin, deckId } = setup();
    const before = db.select().from(user).all().length;

    expect(
      codeOf(() =>
        inviteAndShare(db, {
          email: "nope",
          invitedBy: admin.id,
          deckId,
          access: "view",
        }),
      ),
    ).toBe("invalid_email");
    expect(db.select().from(user).all().length).toBe(before);
  });

  it("adds no user when the share fails", () => {
    const { db, admin } = setup();
    const before = db.select().from(user).all().length;

    expect(() =>
      inviteAndShare(db, {
        email: "late@x.io",
        invitedBy: admin.id,
        deckId: "gone",
        access: "view",
      }),
    ).toThrow(/not_found/);
    expect(db.select().from(user).all().length).toBe(before);
  });
});

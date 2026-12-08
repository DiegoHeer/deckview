import { beforeEach, describe, expect, it } from "vitest";
import { linkNameError } from "@/lib/link-name";
import type { Db } from "./client";
import { createDeck } from "./decks";
import {
  createLink,
  deckLink,
  findLinkByName,
  isLinkActive,
  isLinkNameTaken,
  LinkError,
  recordVisit,
  renameLink,
  revokeLink,
  setLinkOptions,
  setLinkPassword,
} from "./links";
import { linkVisit, user } from "./schema";
import { createTestDb } from "./test-db";

let db: Db;
let deckId: string;

function newDeck(title: string) {
  return createDeck(db, {
    ownerId: "owner",
    title,
    kind: "html",
    version: {
      originalName: "a.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
}

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof LinkError) return e.code;
    throw e;
  }
  return undefined;
}

beforeEach(() => {
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  deckId = newDeck("Pitch");
});

describe("createLink", () => {
  it("makes a link with a valid name and every option off", () => {
    const link = createLink(db, deckId);
    expect(linkNameError(link.name)).toBeNull();
    expect(link).toMatchObject({
      deckId,
      requireEmail: false,
      allowDownload: false,
      allowOldVersions: false,
      expiresAt: null,
      revokedAt: null,
    });
    expect(deckLink(db, deckId)?.id).toBe(link.id);
    expect(findLinkByName(db, link.name)?.id).toBe(link.id);
  });
});

describe("createLink when a name was taken in between", () => {
  it("tries a new name", () => {
    const first = createLink(db, newDeck("Other"));
    const names = [first.name, "fresh-name"];
    const link = createLink(db, deckId, () => names.shift() ?? "never");
    expect(link.name).toBe("fresh-name");
  });
});

describe("renameLink", () => {
  it("renames a link", () => {
    const link = createLink(db, deckId);
    renameLink(db, link.id, "kve-pitch");
    expect(deckLink(db, deckId)?.name).toBe("kve-pitch");
  });

  it("refuses a name another link holds", () => {
    const other = createLink(db, newDeck("Other"));
    renameLink(db, other.id, "kve-pitch");
    const link = createLink(db, deckId);
    expect(codeOf(() => renameLink(db, link.id, "kve-pitch"))).toBe(
      "name_taken",
    );
  });

  it("refuses the name of a revoked link", () => {
    const old = createLink(db, deckId);
    renameLink(db, old.id, "kve-pitch");
    revokeLink(db, old.id);
    const link = createLink(db, deckId);
    expect(codeOf(() => renameLink(db, link.id, "kve-pitch"))).toBe(
      "name_taken",
    );
  });

  it("says not_found for an unknown link", () => {
    expect(codeOf(() => renameLink(db, "nope", "kve-pitch"))).toBe("not_found");
  });
});

describe("revokeLink", () => {
  it("turns the link off and keeps its name taken", () => {
    const link = createLink(db, deckId);
    revokeLink(db, link.id);
    expect(deckLink(db, deckId)).toBeUndefined();
    const revoked = findLinkByName(db, link.name);
    expect(revoked && isLinkActive(revoked)).toBe(false);
    expect(isLinkNameTaken(db, link.name)).toBe(true);
  });
});

describe("isLinkActive", () => {
  it("follows the expiry date", () => {
    const link = createLink(db, deckId);
    const now = Date.now();
    expect(isLinkActive({ ...link, expiresAt: new Date(now - 1) }, now)).toBe(
      false,
    );
    expect(isLinkActive({ ...link, expiresAt: new Date(now + 1) }, now)).toBe(
      true,
    );
    expect(isLinkActive(link, now)).toBe(true);
  });
});

describe("setLinkOptions", () => {
  it("changes only the given option", () => {
    const link = createLink(db, deckId);
    setLinkOptions(db, link.id, { allowDownload: true });
    expect(deckLink(db, deckId)).toMatchObject({
      allowDownload: true,
      requireEmail: false,
      allowOldVersions: false,
      expiresAt: null,
    });
  });
});

describe("setLinkPassword", () => {
  it("stores the hash with the date it was set", () => {
    const link = createLink(db, deckId);
    const now = new Date(Date.UTC(2026, 11, 8));
    setLinkPassword(db, link.id, "scrypt$salt$key", now);
    expect(deckLink(db, deckId)).toMatchObject({
      passwordHash: "scrypt$salt$key",
      passwordSetAt: now,
    });
  });

  it("clears both when the password is removed", () => {
    const link = createLink(db, deckId);
    setLinkPassword(db, link.id, "scrypt$salt$key");
    setLinkPassword(db, link.id, null);
    expect(deckLink(db, deckId)).toMatchObject({
      passwordHash: null,
      passwordSetAt: null,
    });
  });

  it("says not_found for an unknown link", () => {
    expect(codeOf(() => setLinkPassword(db, "nope", null))).toBe("not_found");
  });
});

describe("recordVisit", () => {
  it("stores the email and user agent", () => {
    const link = createLink(db, deckId);
    recordVisit(db, link.id, "guest@customer.com", "Firefox");
    expect(db.select().from(linkVisit).all()).toMatchObject([
      { linkId: link.id, email: "guest@customer.com", userAgent: "Firefox" },
    ]);
  });
});

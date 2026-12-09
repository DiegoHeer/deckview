import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createDeck } from "@/db/decks";
import { createLink } from "@/db/links";
import { linkCode, user } from "@/db/schema";
import { createTestDb } from "@/db/test-db";
import { CODE_TTL_MS } from "./code-timing";
import { checkCode, issueCode } from "./link-codes";

const secret = "s".repeat(32);
const NOW = Date.UTC(2026, 11, 8);
let db: Db;
let key: { linkId: string; email: string };

const issue = (now = NOW, generate = () => "482913") =>
  issueCode(db, secret, key, now, generate);
const check = (input: string, now = NOW) =>
  checkCode(db, secret, key, input, now);

beforeEach(() => {
  db = createTestDb();
  db.insert(user)
    .values({ id: "owner", name: "Olga", email: "owner@example.com" })
    .run();
  const deckId = createDeck(db, {
    ownerId: "owner",
    title: "Pitch",
    kind: "html",
    version: {
      originalName: "a.html",
      kind: "html",
      sizeBytes: 1,
      sha256: "x",
    },
  }).deck.id;
  key = { linkId: createLink(db, deckId).id, email: "viewer@example.com" };
});

describe("link codes", () => {
  it("issues a code that checks once", () => {
    expect(issue()).toEqual({ ok: true, code: "482913" });
    expect(check("482913")).toEqual({ ok: true });
    expect(check("482913")).toEqual({ ok: false, reason: "expired" });
  });

  it("ignores spaces and dashes in the code", () => {
    issue();
    expect(check("482 913").ok).toBe(true);
  });

  it("counts down wrong tries, then kills the code", () => {
    issue();
    expect(check("000000")).toEqual({
      ok: false,
      reason: "wrong",
      triesLeft: 4,
    });
    for (let i = 0; i < 4; i++) check("000000");
    expect(check("482913")).toEqual({ ok: false, reason: "expired" });
  });

  it("expires after 10 minutes", () => {
    issue();
    expect(check("482913", NOW + CODE_TTL_MS)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("a new code kills the older one", () => {
    issue(NOW, () => "111111");
    issue(NOW + 31_000, () => "222222");
    expect(check("111111", NOW + 32_000).ok).toBe(false);
    expect(check("222222", NOW + 32_000).ok).toBe(true);
  });

  it("waits 30 seconds between codes", () => {
    issue();
    expect(issue(NOW + 29_000)).toEqual({ ok: false, reason: "wait" });
  });

  it("allows 5 codes per hour per link and email", () => {
    for (let i = 0; i < 5; i++) issue(NOW + i * 31_000);
    expect(issue(NOW + 5 * 31_000)).toEqual({ ok: false, reason: "hourly" });
  });

  it("keeps no plain code in the table", () => {
    issue();
    expect(JSON.stringify(db.select().from(linkCode).all())).not.toContain(
      "482913",
    );
  });

  it("deletes rows older than one day when it writes a code", () => {
    issue(NOW - 25 * 3600_000);
    issue(NOW);
    expect(db.select().from(linkCode).all()).toHaveLength(1);
  });
});
